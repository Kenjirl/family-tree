import { getIndex } from "../graph/index";
import { familySide, siblingsOf } from "../graph/queries";
import { lifespan } from "../graph/toCytoscape";
import {
  relationCountOf,
  removePerson,
  removeRelation,
  updatePerson,
  updateRelation,
  type PersonPatch,
} from "../model/ops";
import type { RelativeRole } from "../model/relatives";
import { compareNames } from "../model/text";
import type {
  FamilyTree,
  Gender,
  ParentKind,
  Person,
  SpouseStatus,
} from "../model/types";
import { avatar, clanBadge } from "./avatar";
import { focusPerson, tryApply, type AppContext } from "./context";
import { clear, h } from "./dom";
import { clanField } from "./pickers";
import {
  cls,
  DATE_PLACEHOLDER,
  errorBox,
  field,
  genderSelect,
  selectInput,
  textInput,
} from "./forms";
import { icon, type IconName } from "./icons";
import {
  GENDER_LABELS,
  PARENT_KIND_LABELS,
  siblingTags,
  SPOUSE_STATUS_LABELS,
} from "./labels";
import { openAddRelationModal } from "./modals/addRelation";
import { confirmDialog } from "./modals/confirm";
import { toast } from "./toast";
import { t } from "../i18n";

type FieldKey = "name" | "gender" | "birthDate" | "deathDate" | "notes";

interface PersonForm {
  personId: string;
  element: HTMLElement;
  sync(person: Person): void;
}

export function createPanel(ctx: AppContext): HTMLElement {
  const content = h("div", { class: "flex flex-col gap-5 p-4" });
  const root = h(
    "aside",
    {
      class:
        "scroll-thin w-[90vw] max-w-sm shrink-0 flex-col overflow-y-auto border-l border-stone-200 bg-white md:w-[22rem] md:max-w-none",
      attrs: { "aria-label": t("panel.label") },
    },
    content,
  );

  let form: PersonForm | undefined;
  const header = h("div", { class: "flex flex-col gap-3" });
  const relationsBox = h("div", { class: "flex flex-col gap-3" });

  const render = () => {
    const tree = ctx.store.tree;
    const id = ctx.selection.id;
    const person = id ? getIndex(tree).persons.get(id) : undefined;
    if (!person) {
      form = undefined;
      content.replaceChildren(emptyPanel());
      return;
    }
    if (form?.personId !== person.id) {
      form = createPersonForm(ctx, person);
      content.replaceChildren(
        header,
        createActions(ctx, person.id),
        relationsBox,
        form.element,
        createDangerZone(ctx, person.id),
      );
    }
    form.sync(person);
    const sideCount = familySide(tree, person.id, {
      includeSpouses: ctx.includeSpouses.value,
    }).size;
    header.replaceChildren(personHeader(person, sideCount));
    clear(relationsBox);
    relationsBox.append(...relationSections(ctx, tree, person.id));
  };

  ctx.store.subscribe((tree, change) => {
    if (change.kind === "exported") return;
    if (ctx.selection.id && !getIndex(tree).persons.has(ctx.selection.id))
      ctx.selection.set(null);
    else render();
  });
  ctx.selection.subscribe(render);
  ctx.includeSpouses.subscribe(render);
  render();
  return root;
}

function emptyPanel(): HTMLElement {
  return h(
    "div",
    { class: "flex flex-col items-center gap-3 px-4 py-16 text-center" },
    h(
      "span",
      {
        class:
          "flex size-12 items-center justify-center rounded-full bg-stone-100 text-stone-400",
      },
      icon("user", 22),
    ),
    h(
      "h2",
      { class: "text-sm font-semibold text-stone-900" },
      t("panel.noneTitle"),
    ),
    h(
      "p",
      { class: "max-w-[16rem] text-sm text-stone-500" },
      t("panel.noneText"),
    ),
  );
}

function personHeader(person: Person, sideCount: number): DocumentFragment {
  const years = lifespan(person);
  const fragment = document.createDocumentFragment();
  fragment.append(
    h(
      "div",
      { class: "flex items-center gap-3" },
      avatar(person, "lg"),
      h(
        "div",
        { class: "min-w-0" },
        h(
          "div",
          { class: "flex min-w-0 items-center gap-2" },
          h(
            "h2",
            {
              class:
                "truncate text-lg leading-tight font-semibold text-stone-900",
            },
            person.name,
          ),
          person.clan && clanBadge(person.clan, "md"),
        ),
        h(
          "p",
          {
            class:
              "mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-stone-500",
          },
          GENDER_LABELS[person.gender],
          years &&
            h(
              "span",
              { class: "text-stone-300", attrs: { "aria-hidden": "true" } },
              "•",
            ),
          years &&
            h(
              "span",
              { class: "tabular-nums" },
              person.deathDate ? t("panel.deceasedSuffix", { years }) : years,
            ),
        ),
      ),
    ),
    h(
      "p",
      {
        class:
          "flex items-center gap-2 rounded-lg bg-brand-50 px-3 py-2 text-xs font-medium text-brand-800 ring-1 ring-brand-100 ring-inset",
        attrs: { "aria-live": "polite" },
      },
      t("panel.highlighted", { n: sideCount, name: person.name }),
    ),
  );
  return fragment;
}

function createPersonForm(ctx: AppContext, person: Person): PersonForm {
  const id = person.id;
  const name = textInput({ "aria-label": t("field.name") });
  const clan = clanField(() => ctx.store.tree, person.clan, {
    onChange: (value) =>
      error.show(
        tryApply(ctx.store, (t) => updatePerson(t, id, { clan: value ?? "" })),
      ),
  });
  const gender = genderSelect(person.gender);
  const birth = textInput({ placeholder: DATE_PLACEHOLDER });
  const death = textInput({ placeholder: DATE_PLACEHOLDER });
  const notes = h("textarea", { class: cls.input, attrs: { rows: 3 } });
  const error = errorBox();
  const controls: Record<
    FieldKey,
    HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
  > = {
    name,
    gender,
    birthDate: birth,
    deathDate: death,
    notes,
  };

  const commit = (key: FieldKey) => {
    const current = ctx.store.tree.persons.find((p) => p.id === id);
    if (!current) return;
    const value = controls[key].value;
    if ((current[key] ?? "") === value.trim() && key !== "gender") {
      error.show(null);
      return;
    }
    const patch: PersonPatch =
      key === "gender" ? { gender: value as Gender } : { [key]: value };
    error.show(tryApply(ctx.store, (t) => updatePerson(t, id, patch)));
  };

  for (const key of Object.keys(controls) as FieldKey[]) {
    const control = controls[key];
    control.addEventListener("change", () => commit(key));
    if (control instanceof HTMLInputElement) {
      control.addEventListener("keydown", (event) => {
        if (event.key === "Enter") control.blur();
        if (event.key === "Escape") {
          const current = ctx.store.tree.persons.find((p) => p.id === id);
          control.value = current?.[key as Exclude<FieldKey, "gender">] ?? "";
          error.show(null);
          control.blur();
        }
      });
    }
  }

  const element = h(
    "section",
    {
      class: "flex flex-col gap-3 rounded-xl border border-stone-200 p-3.5",
      attrs: { "aria-label": t("panel.personal") },
    },
    h(
      "div",
      { class: "flex items-center justify-between" },
      h("h3", { class: cls.sectionTitle }, t("panel.personal")),
      h("span", { class: "text-[11px] text-stone-400" }, t("panel.autosaved")),
    ),
    field(t("field.name"), name),
    field(t("clan.label"), clan.element),
    field(t("field.gender"), gender),
    h(
      "div",
      { class: "grid grid-cols-2 gap-2" },
      field(t("field.birthDate"), birth),
      field(t("field.deathDate"), death),
    ),
    field(t("field.notes"), notes),
    error.element,
  );

  return {
    personId: id,
    element,
    sync(p) {
      if (document.activeElement !== clan.input) clan.setValue(p.clan ?? null);
      for (const key of Object.keys(controls) as FieldKey[]) {
        const control = controls[key];
        if (document.activeElement === control) continue;
        if (
          !error.element.classList.contains("hidden") &&
          control.value !== (p[key] ?? "")
        )
          continue;
        control.value = p[key] ?? "";
      }
    },
  };
}

function relationSections(
  ctx: AppContext,
  tree: FamilyTree,
  id: string,
): HTMLElement[] {
  const index = getIndex(tree);
  const nameOf = (pid: string) => index.persons.get(pid)?.name ?? pid;
  const byName = <T extends { id: string }>(items: T[]) =>
    items.slice().sort((a, b) => compareNames(nameOf(a.id), nameOf(b.id)));

  const personLink = (pid: string) => {
    const person = index.persons.get(pid);
    return h(
      "button",
      {
        class:
          "group flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium text-stone-800",
        attrs: { type: "button", title: t("panel.pick", { name: nameOf(pid) }) },
        on: { click: () => focusPerson(ctx, pid) },
      },
      person && avatar(person),
      h(
        "span",
        { class: "truncate group-hover:text-brand-700 group-hover:underline" },
        nameOf(pid),
      ),
    );
  };

  const removeButton = (relationId: string, description: string) =>
    h(
      "button",
      {
        class:
          "shrink-0 rounded-md p-1 text-stone-300 transition-colors hover:bg-red-50 hover:text-red-600",
        attrs: {
          type: "button",
          "aria-label": t("panel.removeRelationAria", { desc: description }),
          title: t("panel.removeRelation"),
        },
        on: {
          click: async () => {
            const ok = await confirmDialog({
              title: t("panel.removeRelationTitle"),
              message: t("panel.removeRelationText", { desc: description }),
              confirmLabel: t("common.delete"),
              danger: true,
            });
            if (!ok) return;
            const message = tryApply(ctx.store, (t) =>
              removeRelation(t, relationId),
            );
            toast(message ?? t("panel.relationRemoved"), message ? "error" : "info");
          },
        },
      },
      icon("x", 14),
    );

  const smallSelect = <T extends string>(
    options: Record<T, string>,
    value: T,
    label: string,
    onChange: (v: T) => string | null,
  ) => {
    const select = selectInput(options, value, { "aria-label": label });
    select.className =
      "shrink-0 cursor-pointer rounded-md border border-stone-200 bg-stone-50 px-1.5 py-1 text-xs text-stone-600 hover:border-stone-300 focus:border-brand-600 focus:outline-none";
    select.addEventListener("change", () => {
      const message = onChange(select.value as T);
      if (message) {
        select.value = value;
        toast(message, "error", 4000);
      }
    });
    return select;
  };

  const row = (...children: (Node | false | null | undefined)[]) =>
    h("li", { class: "flex items-center gap-2 px-3 py-2" }, ...children);

  const section = (title: string, iconName: IconName, items: HTMLElement[]) =>
    h(
      "section",
      {
        class: "rounded-xl border border-stone-200",
        attrs: { "aria-label": title },
      },
      h(
        "h3",
        {
          class: "flex items-center gap-2 border-b border-stone-100 px-3 py-2",
        },
        icon(iconName, 14, "text-stone-400"),
        h("span", { class: `${cls.sectionTitle} flex-1` }, title),
        h(
          "span",
          { class: "text-[11px] text-stone-400 tabular-nums" },
          String(items.length),
        ),
      ),
      items.length > 0
        ? h("ul", { class: "divide-y divide-stone-100" }, ...items)
        : h("p", { class: "px-3 py-2 text-sm text-stone-400" }, t("panel.none")),
    );

  const self = nameOf(id);

  const parents = byName(index.parents.get(id) ?? []).map((link) =>
    row(
      personLink(link.id),
      smallSelect(
        PARENT_KIND_LABELS,
        link.kind,
        t("panel.kindOf", { name: nameOf(link.id) }),
        (kind: ParentKind) =>
          tryApply(ctx.store, (t) =>
            updateRelation(t, link.relationId, { kind }),
          ),
      ),
      removeButton(link.relationId, t("panel.descParent", { parent: nameOf(link.id), child: self })),
    ),
  );

  const spouses = byName(index.spouses.get(id) ?? []).map((link) =>
    row(
      personLink(link.id),
      smallSelect(
        SPOUSE_STATUS_LABELS,
        link.status,
        t("panel.statusWith", { name: nameOf(link.id) }),
        (status: SpouseStatus) =>
          tryApply(ctx.store, (t) =>
            updateRelation(t, link.relationId, { status }),
          ),
      ),
      removeButton(link.relationId, t("panel.descSpouse", { a: self, b: nameOf(link.id) })),
    ),
  );

  const children = byName(index.children.get(id) ?? []).map((link) =>
    row(
      personLink(link.id),
      link.kind !== "biological" &&
        h(
          "span",
          {
            class:
              "rounded-md bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-600",
          },
          PARENT_KIND_LABELS[link.kind],
        ),
      removeButton(link.relationId, t("panel.descParent", { parent: self, child: nameOf(link.id) })),
    ),
  );

  const directManual = new Map(
    (index.manualSiblings.get(id) ?? []).map((l) => [l.id, l.relationId]),
  );
  const siblings = byName(siblingsOf(tree, id)).map((s) => {
    const relationId = directManual.get(s.id);
    return row(
      personLink(s.id),
      ...siblingTags(tree, id, s).map((tag) =>
        h(
          "span",
          {
            class:
              "rounded-md bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-600",
          },
          tag,
        ),
      ),
      relationId !== undefined &&
        removeButton(relationId, t("panel.descSibling", { a: self, b: nameOf(s.id) })),
    );
  });

  return [
    section(t("panel.parents"), "parents", parents),
    section(t("panel.spouses"), "heart", spouses),
    section(t("panel.children"), "child", children),
    section(t("panel.siblings"), "siblings", siblings),
  ];
}

function createActions(ctx: AppContext, id: string): HTMLElement {
  const add = (role: RelativeRole, iconName: IconName) => {
    const label = t(`role.${role}`);
    return h(
      "button",
      {
        class: cls.outline,
        attrs: {
          type: "button",
          "aria-label": t("relation.add", { role: label }),
          title: t("relation.add", { role: label }),
        },
        on: { click: () => openAddRelationModal(ctx, id, role) },
      },
      icon(iconName, 15, "text-brand-700"),
      label.charAt(0).toUpperCase() + label.slice(1),
    );
  };

  return h(
    "section",
    {
      class: "grid grid-cols-2 gap-2",
      attrs: { "aria-label": t("panel.addRelation") },
    },
    add("spouse", "heart"),
    add("child", "child"),
    add("parent", "parents"),
    add("sibling", "siblings"),
  );
}

function createDangerZone(ctx: AppContext, id: string): HTMLElement {
  const remove = async () => {
    const tree = ctx.store.tree;
    const person = tree.persons.find((p) => p.id === id);
    if (!person) return;
    const count = relationCountOf(tree, id);
    const ok = await confirmDialog({
      title: t("panel.deletePersonTitle", { name: person.name }),
      message:
        count > 0
          ? t("panel.deletePersonText", { name: person.name, n: count })
          : t("panel.deletePersonLonely", { name: person.name }),
      confirmLabel: t("common.delete"),
      danger: true,
    });
    if (!ok) return;
    const message = tryApply(ctx.store, (t) => removePerson(t, id));
    toast(message ?? t("panel.deleted", { name: person.name }), message ? "error" : "info");
  };

  return h(
    "div",
    { class: "border-t border-stone-100 pt-3" },
    h(
      "button",
      {
        class: `${cls.danger} -ml-1`,
        attrs: { type: "button" },
        on: { click: () => void remove() },
      },
      icon("trash", 15),
      t("panel.deletePerson"),
    ),
  );
}
