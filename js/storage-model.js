export const DATA_COLLECTIONS = ["accounts", "cards", "transactions", "categories", "recurring", "loans", "budgets", "chat"];

export function stableValue(value) {
  if (Array.isArray(value)) return `[${value.map(stableValue).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map(key=>`${JSON.stringify(key)}:${stableValue(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function sameValue(a,b) {
  return stableValue(a) === stableValue(b);
}

export function diffRecords(previous,next) {
  const before = new Map(previous.map(record=>[String(record.id),record]));
  const after = new Map(next.map(record=>[String(record.id),record]));
  const changes = [];
  for (const [id,record] of before) if (!after.has(id)) changes.push({id,kind:"delete"});
  for (const [id,record] of after) {
    const old = before.get(id);
    if (!old || !sameValue(old,record)) changes.push({id,kind:"set",data:record});
  }
  return changes;
}
