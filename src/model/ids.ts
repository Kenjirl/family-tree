interface HasIds {
  has(id: string): boolean;
}

function randomPart(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 8);
}

function generate(prefix: string, existing?: HasIds): string {
  for (;;) {
    const id = prefix + randomPart();
    if (!existing?.has(id)) return id;
  }
}

export function newPersonId(existing?: HasIds): string {
  return generate('p_', existing);
}

export function newRelationId(existing?: HasIds): string {
  return generate('r_', existing);
}
