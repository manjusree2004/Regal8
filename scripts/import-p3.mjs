import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (process.argv[2] !== "--replace-studio") {
  console.error("This replaces every project, task, and cost in the studio. Run it only with --replace-studio.");
  process.exit(1);
}

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split("\n")
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => {
      const index = line.indexOf("=");
      return [line.slice(0, index), line.slice(index + 1)];
    }),
);

const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// Payment book lines. Dates written 5.5.27, 8.6.27, 4.7.27, and 15.7,26 in the
// sheet sit inside May–July 2026, so those four days are stored as 2026.
const lines = [
  ["2025-10-08", "Payment", "Shabaz", 3000, "transfer"],
  ["2025-10-11", "Payment", "Shabaz", 5000, "transfer"],
  ["2025-10-28", "Great structure first payment", "Mubeen", 50000, "transfer"],
  ["2025-10-28", "Great structure second payment", "Mubeen", 36000, "transfer"],
  ["2025-11-06", "Cement for tie beam concrete", "Shabaz", 5520, "transfer"],
  ["2025-11-12", "Refilling sand", "Shabaz", 3000, "transfer"],
  ["2025-11-15", "Sand balance", "Shabaz", 1500, "transfer"],
  ["2025-11-18", "Site expense (SRC)", "Shabaz", 2500, "transfer"],
  ["2025-11-24", "Site expense", "Shabaz", 1000, "transfer"],
  ["2025-11-25", "Site expense", "Shabaz", 5000, "transfer"],
  ["2025-11-27", "Site expense", "Shabaz", 500, "transfer"],
  ["2025-12-05", "Scaffolding", "Shabaz", 7000, "transfer"],
  ["2025-12-05", "Scaffolding", "Shabaz", 2000, "transfer"],
  ["2025-12-06", "Site expense", "Shabaz", 4000, "transfer"],
  ["2025-12-07", "Site expense", "Shabaz", 10000, "transfer"],
  ["2025-12-08", "Steel payment", "Mubeen", 22000, "transfer"],
  ["2025-12-10", "Steel fixer", "Shabaz", 1600, "transfer"],
  ["2025-12-10", "Site expense", "Shabaz", 3000, "transfer"],
  ["2025-12-10", "Steel fixer", "Shabaz", 2000, "transfer"],
  ["2025-12-11", "Site expense", "Shabaz", 3000, "transfer"],
  ["2025-12-23", "NBD account for slab", "Shabaz", 15000, "transfer"],
  ["2025-12-24", "Steel fixer and labour", "Shabaz", 5000, "transfer"],
  ["2025-12-27", "Scaffolding sell off", "Shabaz", 5900, "cash"],
  ["2025-12-29", "Miscellaneous", "Shabaz", 312, "transfer"],
  ["2025-12-31", "Site expense", "Shabaz", 1000, "transfer"],
  ["2026-01-04", "Crane", "Shabaz", 200, "cash"],
  ["2026-01-06", "Site expense", "Shabaz", 4000, "transfer"],
  ["2026-01-10", "Block", "Tech Block", 9000, "transfer"],
  ["2026-01-10", "Mubeen payment, steel", "Mubeen", 8000, "transfer"],
  ["2026-01-10", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-01-12", "Media building", "", 750, "transfer"],
  ["2026-01-13", "Site expense", "Shabaz", 3000, "transfer"],
  ["2026-01-14", "Block", "Tech Block", 2105, "transfer"],
  ["2026-01-14", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-01-15", "Site expense", "Shabaz", 3000, "transfer"],
  ["2026-01-16", "Admin expenses", "", 5000, "transfer"],
  ["2026-01-16", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-01-19", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-01-20", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-01-22", "Site expense, concrete slab", "Shabaz", 15000, "transfer"],
  ["2026-01-23", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-01-26", "Site expense", "Shabaz", 7200, "transfer"],
  ["2026-01-27", "Mubeen payment, steel", "Mubeen", 4700, "transfer"],
  ["2026-01-29", "Site expense", "Shabaz", 3000, "transfer"],
  ["2026-01-31", "Site expense", "Shabaz", 7000, "transfer"],
  ["2026-02-03", "Tech block", "Tech Block", 3300, "transfer"],
  ["2026-02-03", "Site expense", "Shabaz", 2500, "transfer"],
  ["2026-02-04", "Site expense", "Shabaz", 4000, "transfer"],
  ["2026-02-06", "Block payment", "Tech Block", 3800, "transfer"],
  ["2026-02-08", "Site expense", "Shabaz", 4000, "transfer"],
  ["2026-02-08", "Saeed AC", "Saeed", 3000, "transfer"],
  ["2026-02-10", "Nabeel payment", "Shabaz", 2000, "cash"],
  ["2026-02-10", "Site expense", "Shabaz", 6000, "transfer"],
  ["2026-02-10", "Mubeen payment", "Shabaz", 500, "cash"],
  ["2026-02-10", "Block payment", "Tech Block", 2380, "transfer"],
  ["2026-02-12", "Steel", "Shabaz", 2800, "transfer"],
  ["2026-02-13", "Site expense", "Shabaz", 3000, "cash"],
  ["2026-02-15", "Site expense", "Shabaz", 3000, "transfer"],
  ["2026-02-18", "Site expense", "Shabaz", 4000, "transfer"],
  ["2026-02-23", "Site expense", "Shabaz", 4000, "transfer"],
  ["2026-02-24", "WC tank", "Shabaz", 3300, "cash"],
  ["2026-02-24", "Site expense", "Shabaz", 4000, "transfer"],
  ["2026-03-04", "Site expense", "Shabaz", 5000, "transfer"],
  ["2026-03-17", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-03-20", "Site expense", "Shabaz", 1000, "transfer"],
  ["2026-03-26", "Site expense", "Shabaz", 2500, "transfer"],
  ["2026-03-30", "Site expense", "Shabaz", 20000, "transfer"],
  ["2026-03-30", "Saeed AC", "Saeed", 2500, "transfer"],
  ["2026-04-09", "Blocks", "Tech Block", 3351, "transfer"],
  ["2026-04-11", "Site expense", "Shabaz", 8000, "transfer"],
  ["2026-04-14", "Blocks", "Tech Block", 5800, "transfer"],
  ["2026-04-15", "Marble, outdoor", "Shabaz", 8000, "transfer"],
  ["2026-04-15", "Site expense", "Shabaz", 3000, "transfer"],
  ["2026-04-17", "Lights", "Dragon Mart", 533.3, "cash"],
  ["2026-04-18", "Site expense", "Shabaz", 5000, "transfer"],
  ["2026-04-19", "Site expense", "Shabaz", 6000, "transfer"],
  ["2026-04-20", "Site expense", "Shabaz", 5000, "transfer"],
  ["2026-04-22", "Site expense", "Shabaz", 5000, "transfer"],
  ["2026-04-27", "Site expense", "Shabaz", 5000, "transfer"],
  ["2026-04-28", "Site expense", "Shabaz", 5000, "transfer"],
  ["2026-04-29", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-05-01", "Site expense", "Shabaz", 4000, "transfer"],
  ["2026-05-02", "Site expense", "Shabaz", 5000, "transfer"],
  ["2026-05-03", "Tiles payment", "Tareeq", 7700, "transfer"],
  ["2026-05-03", "DB advance", "Shabaz", 1500, "transfer"],
  ["2026-05-04", "Site expense", "Shabaz", 5000, "transfer"],
  ["2026-05-05", "Site expense", "Shabaz", 3000, "transfer"],
  ["2026-05-05", "Site expense", "Shabaz", 1000, "transfer"],
  ["2026-05-06", "Scaffolding cash, site expense", "Shabaz", 4000, "cash"],
  ["2026-05-07", "Site expense", "Shabaz", 9000, "transfer"],
  ["2026-05-10", "Site expense", "Shabaz", 3500, "transfer"],
  ["2026-05-11", "Site expense", "Shabaz", 3500, "transfer"],
  ["2026-05-12", "Site expense", "Shabaz", 1500, "transfer"],
  ["2026-05-13", "Site expense", "Shabaz", 1500, "transfer"],
  ["2026-05-15", "Site expense", "Shabaz", 1500, "transfer"],
  ["2026-05-15", "Aluminium window", "Nouman", 5000, "transfer"],
  ["2026-05-15", "Site expense", "Shabaz", 2500, "transfer"],
  ["2026-05-16", "Site expense", "Shabaz", 4000, "transfer"],
  ["2026-05-18", "Site expense", "Shabaz", 7000, "transfer"],
  ["2026-05-20", "Site expense", "Shabaz", 3000, "transfer"],
  ["2026-05-23", "Site expense", "Shabaz", 6000, "transfer"],
  ["2026-05-26", "Drain covers", "Dragon Mart", 1500, "cash"],
  ["2026-05-31", "Tiles payment", "Ceraluxe", 7730, "transfer"],
  ["2026-06-01", "Site expense", "Shabaz", 6000, "transfer"],
  ["2026-06-03", "Site expense", "Shabaz", 3000, "transfer"],
  ["2026-06-06", "Site expense", "Shabaz", 4000, "transfer"],
  ["2026-06-06", "Site expense", "Shabaz", 5000, "transfer"],
  ["2026-06-07", "Site expense", "Shabaz", 4000, "transfer"],
  ["2026-06-08", "Aluminium payment", "Nouman", 5000, "transfer"],
  ["2026-06-08", "Site expense", "Shabaz", 5000, "transfer"],
  ["2026-06-11", "Site expense", "Shabaz", 4000, "transfer"],
  ["2026-06-13", "Site expense", "Shabaz", 4000, "transfer"],
  ["2026-06-13", "DB advance", "Shabaz", 1300, "cash"],
  ["2026-06-14", "Site expense", "Shabaz", 3000, "transfer"],
  ["2026-06-17", "Aluminium window", "Nouman", 9000, "transfer"],
  ["2026-06-17", "Site expense", "Shabaz", 3000, "transfer"],
  ["2026-06-17", "Site expense", "Shabaz", 3000, "transfer"],
  ["2026-06-18", "Stair tiles", "Tareeq", 7280, "transfer"],
  ["2026-06-19", "Site expense", "Shabaz", 3000, "transfer"],
  ["2026-06-20", "Kitchen payment", "Sana", 5000, "transfer"],
  ["2026-06-20", "Site expense from scaffolding sold", "Shabaz", 3000, "cash"],
  ["2026-06-22", "Aluminium door", "Nouman", 900, "transfer"],
  ["2026-06-22", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-06-23", "Wardrobe payment", "Masafi", 6500, "transfer"],
  ["2026-06-23", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-06-23", "Site expense, scrap sold", "Shabaz", 500, "cash"],
  ["2026-06-25", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-06-27", "Site expense", "Shabaz", 2500, "transfer"],
  ["2026-06-28", "Aluminium door, roof", "Nouman", 900, "transfer"],
  ["2026-06-30", "Lights", "Sherif Dragon", 5300, "transfer"],
  ["2026-06-30", "Aluminium window", "Nouman", 5000, "transfer"],
  ["2026-06-30", "Door advance", "Sayed", 7000, "transfer"],
  ["2026-06-30", "Tiles payment", "Ceraluxe Salman", 6500, "transfer"],
  ["2026-07-01", "Site expense", "Shabaz", 9000, "transfer"],
  ["2026-07-01", "Site expense", "Shabaz", 3000, "transfer"],
  ["2026-07-02", "Site expense", "Shabaz", 4000, "transfer"],
  ["2026-07-04", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-07-04", "Site expense", "Shabaz", 4000, "transfer"],
  ["2026-07-05", "Site expense", "Shabaz", 3500, "transfer"],
  ["2026-07-08", "Door next payment", "Sayed", 6000, "transfer"],
  ["2026-07-08", "Site expense", "Shabaz", 2300, "cash"],
  ["2026-07-09", "Site expense", "Shabaz", 5000, "transfer"],
  ["2026-07-11", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-07-12", "Tiles payment", "Ceraluxe Salman", 950, "transfer"],
  ["2026-07-13", "Aluminium window and ladder", "Nouman", 5900, "transfer"],
  ["2026-07-14", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-07-15", "Stairs stone", "Tareeq", 2199, "cash"],
  ["2026-07-15", "Site expense", "Shabaz", 2800, "transfer"],
  ["2026-07-17", "Aluminium, handrail and shower glass", "Nouman", 4000, "transfer"],
  ["2026-07-17", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-07-19", "Site expense", "Shabaz", 2500, "transfer"],
  ["2026-07-19", "Lights", "Dragon Mart", 1500, "cash"],
  ["2026-07-20", "Aluminium handrail", "Nouman", 7000, "transfer"],
  ["2026-07-21", "Kitchen payment", "Sana", 4000, "transfer"],
  ["2026-07-22", "Wardrobe payment", "Masafi", 4000, "transfer"],
  ["2026-07-25", "Site expense", "Shabaz", 3000, "transfer"],
  ["2026-07-25", "Wardrobe payment", "Masafi", 2000, "transfer"],
  ["2026-07-26", "Kitchen payment", "Sana", 6000, "transfer"],
  ["2026-07-29", "Site expense", "Shabaz", 5000, "transfer"],
  ["2026-07-29", "Vanity", "Tareeq", 3500, "cash"],
  ["2026-07-29", "Site expense", "Shabaz", 3500, "transfer"],
  ["2026-08-01", "Taps", "Ceramica", 1215, "transfer"],
  ["2026-08-01", "Site expense", "Shabaz", 1000, "transfer"],
  ["2026-08-02", "Doors final", "Sayed", 14134, "cash"],
  ["2026-08-02", "Aluminium", "Nouman", 5000, "transfer"],
  ["2026-08-04", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-08-07", "Washroom fixtures", "Ceramica", 1780, "transfer"],
  ["2026-08-07", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-08-08", "Sanitary", "Nasir", 2600, "transfer"],
  ["2026-08-12", "Wardrobe payment", "Masafi", 2200, "transfer"],
  ["2026-08-14", "Kitchen payment", "Sana", 5000, "transfer"],
  ["2026-08-14", "Chandelier", "Dragon Mart", 4680, "transfer"],
  ["2026-08-14", "Site expense", "Shabaz", 3000, "transfer"],
  ["2026-08-19", "Site expense", "Shabaz", 3000, "transfer"],
  ["2026-08-19", "Milano shower", "", 3291, "transfer"],
  ["2026-08-19", "Kitchen payment", "Sana", 2000, "transfer"],
  ["2026-08-20", "Aluminium payment", "Nouman", 2000, "transfer"],
  ["2026-08-22", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-08-27", "Site expense", "Shabaz", 1000, "transfer"],
  ["2026-08-28", "Aluminium payment", "Nouman", 2000, "transfer"],
  ["2026-08-31", "Site expense", "Shabaz", 2500, "transfer"],
  ["2026-09-01", "Deep cleaning", "", 1260, "transfer"],
  ["2026-09-02", "Site expense", "Shabaz", 2000, "transfer"],
  ["2026-09-10", "Kitchen payment", "Sana", 3000, "transfer"],
  ["2026-09-10", "AIMS payment, garbage", "Mubeen", 3938, "transfer"],
  ["2026-09-14", "Aluminium door", "Nouman", 1900, "transfer"],
  ["2026-09-14", "Watchman salary, generator rent, diesel", "Shabaz", 3750, "transfer"],
];

function materialFor(description) {
  const text = description.toLowerCase();
  if (text.includes("cement")) return ["Cement", "Cement", "bag"];
  if (text.includes("sand")) return ["Filling sand", "Sand", "tonne"];
  if (text.includes("steel") && !text.includes("fixer")) return ["Steel", "Steel", "kg"];
  if (text.startsWith("scaffolding")) return ["Scaffolding", "Scaffolding", "piece"];
  if (text.includes("block")) return ["Blocks", "Blocks", "piece"];
  if (text.includes("marble")) return ["Outdoor marble", "Marble", "square_metre"];
  if (text.includes("chand")) return ["Chandelier", "Chandlier", "piece"];
  if (text.includes("light")) return ["Lights", "Spot lights", "piece"];
  if (text.includes("stair") || text.includes("stairs stone")) return ["Stair tiles", "Stair tiles", "square_metre"];
  if (text.includes("tile")) return ["Tiles", "Tiles", "square_metre"];
  if (text.includes("alum")) return ["Aluminium", "Aluminium", "piece"];
  if (text.includes("kitchen")) return ["Kitchen", "Interior", "piece"];
  if (text.includes("wardrobe")) return ["Wardrobe", "Carpentry", "piece"];
  if (text.includes("door")) return ["Doors", "Carpentry", "piece"];
  if (text.includes("tap")) return ["Taps", "Bathroom fixtures", "piece"];
  if (text.includes("vanity")) return ["Vanity", "Bathroom fixtures", "piece"];
  if (text.includes("sanitary") || text.includes("washroom") || text.includes("shower")) return ["Bathroom fixtures", "Bathroom fixtures", "piece"];
  if (text.includes("wc tank")) return ["WC tank", "Bathroom fixtures", "piece"];
  if (text.includes("drain")) return ["Drain covers", "Civil", "piece"];
  return null;
}

function expenseCategory(description) {
  const text = description.toLowerCase();
  if (text.includes("diesel") || text.includes("generator")) return "fuel";
  if (text.includes("crane")) return "transportation";
  return "miscellaneous";
}

function methodLabel(method) {
  return method === "cash" ? "Cash" : "Bank transfer";
}

function fail(error, step) {
  if (!error) return;
  console.error(step, error.message ?? error);
  process.exit(1);
}

async function wipe(table, column = "id") {
  const { error, count } = await supabase.from(table).delete({ count: "exact" }).neq(column, "00000000-0000-0000-0000-000000000000");
  if (error && /schema cache|does not exist|could not find/i.test(error.message)) {
    console.log(`skip ${table}`);
    return;
  }
  fail(error, `delete ${table}`);
  console.log(`cleared ${table}: ${count ?? 0}`);
}

const paid = lines.reduce((sum, row) => sum + row[3], 0);
console.log(`lines ${lines.length}, paid ${paid.toFixed(2)}`);

await wipe("payment_request_events");
await wipe("payment_requests");
await wipe("snag_comments");
await wipe("snag_files");
await wipe("snag_events");
await wipe("snags");
await wipe("material_transactions");
await wipe("material_movements");
await wipe("attendance");
await wipe("work_progress");
await wipe("equipment_usage");
await wipe("expenses");
await wipe("client_receipts");
await wipe("document_versions");
await wipe("documents");
await wipe("task_updates");
await wipe("tasks");
await wipe("daily_reports");
await wipe("equipment_items");
await wipe("worker_projects", "worker_id");
await wipe("workers");
await wipe("project_members");
await wipe("deadline_changes");
await wipe("activity_events");
await wipe("record_revisions");
await wipe("notifications");
await wipe("projects");
await wipe("material_items");
await wipe("suppliers");
await wipe("clients");

const { data: admins, error: adminError } = await supabase
  .from("profiles")
  .select("id, full_name, role")
  .eq("active", true)
  .order("created_at");
fail(adminError, "profiles");
const actor = admins?.find((person) => person.role === "admin") ?? admins?.[0];
if (!actor) {
  console.error("No active profile to own the records.");
  process.exit(1);
}

const { data: client, error: clientError } = await supabase
  .from("clients")
  .insert({ name: "P3", notes: "Client on the P3 payment book.", created_by: actor.id })
  .select("id")
  .single();
fail(clientError, "client");

const { data: project, error: projectError } = await supabase
  .from("projects")
  .insert({
    code: "P3",
    name: "P3",
    client_id: client.id,
    description: "Existing Great Structure job. Payments below are the lines from the P3 book, 8 Oct 2025 to 14 Sep 2026. The budget is the book figure of AED 1,100,050.",
    start_date: "2025-10-08",
    expected_completion: "2026-09-14",
    completed_on: "2026-09-14",
    status: "completed",
    budget: 1100050,
    created_by: actor.id,
  })
  .select("id")
  .single();
fail(projectError, "project");

if (admins?.length) {
  const members = admins
    .filter((person) => person.role !== "client_rep")
    .map((person) => ({
      project_id: project.id,
      user_id: person.id,
      assignment: person.role === "employee" ? "employee" : "supervisor",
      can_view: true,
      can_edit: person.role === "admin" || person.role === "supervisor",
      can_approve: person.role === "admin",
      can_view_wages: person.role === "admin",
      can_view_costs: person.role === "admin",
      can_update_tasks: true,
      can_view_own_attendance: true,
      can_upload: person.role !== "employee",
    }));
  if (members.length) fail((await supabase.from("project_members").insert(members)).error, "members");
}

const payeeNames = [...new Set(lines.map((row) => row[2]).filter(Boolean))];
const { data: suppliers, error: supplierError } = await supabase
  .from("suppliers")
  .insert(payeeNames.map((name) => ({ name, notes: "Paid from the P3 book.", created_by: actor.id })))
  .select("id, name");
fail(supplierError, "suppliers");
const supplierId = new Map((suppliers ?? []).map((row) => [row.name, row.id]));

const materialNames = new Map();
for (const row of lines) {
  const material = materialFor(row[1]);
  if (material) materialNames.set(material[0], material);
}
const { data: materials, error: materialError } = await supabase
  .from("material_items")
  .insert([...materialNames.values()].map(([name, category, unit]) => ({
    name,
    category,
    unit,
    unit_cost: 0,
    minimum_qty: 0,
    storage_location: "P3 site",
    notes: "Bought on P3. The book records the payment, not a measured quantity, so each receipt is one entry for that payment.",
    supplier_id: null,
    active: true,
    created_by: actor.id,
  })))
  .select("id, name");
fail(materialError, "materials");
const materialId = new Map((materials ?? []).map((row) => [row.name, row.id]));

const expenses = lines.map((row, index) => {
  const [date, description, payee, amount, method] = row;
  const who = payee ? ` · ${payee}` : "";
  return {
    project_id: project.id,
    expense_date: date,
    category: expenseCategory(description),
    amount_net: amount,
    vat_applicable: false,
    vat_rate: 0,
    description: `${description}${who} · ${methodLabel(method)}`,
    receipt_ref: `P3-${String(index + 1).padStart(3, "0")}`,
    approval_status: "approved",
    submitted_by: actor.id,
    created_at: `${date}T12:00:00Z`,
  };
});
for (let offset = 0; offset < expenses.length; offset += 80) {
  fail((await supabase.from("expenses").insert(expenses.slice(offset, offset + 80))).error, `expenses ${offset}`);
}

const receipts = [];
const issues = [];
lines.forEach((row, index) => {
  const [date, description, payee, amount, method] = row;
  const material = materialFor(description);
  if (!material) return;
  const ref = `P3-${String(index + 1).padStart(3, "0")}`;
  const note = `${description}${payee ? ` · ${payee}` : ""} · AED ${amount} · ${methodLabel(method)}. Quantity was not in the book.`;
  const base = {
    material_item_id: materialId.get(material[0]),
    supplier_id: payee ? supplierId.get(payee) ?? null : null,
    quantity: 1,
    unit_cost: 0,
    txn_date: date,
    reference: ref,
    notes: note,
    created_by: actor.id,
    created_at: `${date}T12:00:00Z`,
  };
  receipts.push({ ...base, kind: "receipt", project_id: null });
  issues.push({ ...base, kind: "issue", project_id: project.id });
});
for (let offset = 0; offset < receipts.length; offset += 80) {
  fail((await supabase.from("material_transactions").insert(receipts.slice(offset, offset + 80))).error, `receipts ${offset}`);
}
for (let offset = 0; offset < issues.length; offset += 80) {
  fail((await supabase.from("material_transactions").insert(issues.slice(offset, offset + 80))).error, `issues ${offset}`);
}

const tasks = [
  ["Structure payments", "Mubeen structure payments from the P3 book.", "2025-10-28", "2025-10-28", "high"],
  ["Tie beam concrete and sand filling", "Cement and sand payments in November 2025.", "2025-11-06", "2025-11-15", "high"],
  ["Scaffolding", "Scaffolding hire and later sell-off.", "2025-12-05", "2025-12-27", "medium"],
  ["Steel work", "Steel supply and steel fixer payments.", "2025-12-08", "2026-02-12", "high"],
  ["Blockwork", "Block payments to Tech Block.", "2026-01-10", "2026-04-14", "high"],
  ["Concrete slab", "Slab account and concrete slab site expense.", "2025-12-23", "2026-01-22", "high"],
  ["Air conditioning", "Saeed AC payments.", "2026-02-08", "2026-03-30", "medium"],
  ["Outdoor marble", "Outdoor marble payment.", "2026-04-15", "2026-04-15", "medium"],
  ["Lighting", "Lights and chandelier payments.", "2026-04-17", "2026-08-14", "medium"],
  ["Tiling", "Tile, stair tile, and stairs stone payments.", "2026-05-03", "2026-07-15", "high"],
  ["Aluminium", "Windows, doors, handrail, ladder, and shower glass.", "2026-05-15", "2026-09-14", "high"],
  ["Kitchen", "Kitchen payments to Sana.", "2026-06-20", "2026-09-10", "medium"],
  ["Wardrobes", "Wardrobe payments to Masafi.", "2026-06-23", "2026-08-12", "medium"],
  ["Doors", "Door advance and final payment to Sayed.", "2026-06-30", "2026-08-02", "medium"],
  ["Bathrooms", "WC tank, vanity, taps, sanitary, shower, and washroom fixtures.", "2026-02-24", "2026-08-19", "medium"],
  ["Site running costs", "Site expenses paid across the job, through watchman, generator, and diesel at the end.", "2025-10-08", "2026-09-14", "medium"],
  ["Handover cleaning", "Deep cleaning and garbage clearance.", "2026-09-01", "2026-09-10", "low"],
].map(([title, description, start, deadline, priority]) => ({
  project_id: project.id,
  title,
  description,
  priority,
  start_date: start,
  deadline,
  status: "completed",
  completion_percent: 100,
  remarks: "Finished on this project. Taken from the P3 payment book.",
  created_by: actor.id,
}));
fail((await supabase.from("tasks").insert(tasks)).error, "tasks");

fail((await supabase.from("equipment_items").insert([
  { project_id: project.id, name: "Crane", category: "Lifting", ownership: "rented", provider: "Shabaz", rental_rate: 200, rental_unit: "day", created_by: actor.id },
  { project_id: project.id, name: "Scaffolding", category: "Access", ownership: "rented", provider: "Shabaz", rental_rate: 0, rental_unit: "day", created_by: actor.id },
  { project_id: project.id, name: "Generator", category: "Power", ownership: "rented", provider: "Shabaz", rental_rate: 0, rental_unit: "day", created_by: actor.id },
])).error, "equipment");

const { count: expenseCount } = await supabase.from("expenses").select("id", { count: "exact", head: true }).eq("project_id", project.id);
const { data: sums } = await supabase.from("expenses").select("amount_net").eq("project_id", project.id);
const stored = (sums ?? []).reduce((sum, row) => sum + Number(row.amount_net), 0);
console.log(`project ${project.id}`);
console.log(`expenses ${expenseCount}, stored ${stored.toFixed(2)}, materials ${materials?.length ?? 0}, movements ${receipts.length + issues.length}, tasks ${tasks.length}`);
if (Math.abs(stored - paid) > 0.01) {
  console.error("Stored total does not match the book lines.");
  process.exit(1);
}
