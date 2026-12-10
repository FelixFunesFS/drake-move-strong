import { describe, expect, test } from "bun:test";
import { parseCsv } from "../src/lib/csv";
import { buildImportRows, guessColumns, guessPlan, parseDate } from "../src/lib/memberImport";

describe("reading a PunchPass export", () => {
  test("quoted cells, commas inside names, both line endings and a byte-order mark are handled", () => {
    const rows = parseCsv('\uFEFFName,Email,Pass\r\n"Drake, David",david@example.com,"Gold ""8"" Membership"\n\nAmy Lee,amy@example.com,VIP\n');
    expect(rows).toEqual([["Name", "Email", "Pass"], ["Drake, David", "david@example.com", 'Gold "8" Membership'], ["Amy Lee", "amy@example.com", "VIP"]]);
  });
  test("semicolon-separated files are read too", () => {
    expect(parseCsv("Email;Remaining\na@example.com;3")).toEqual([["Email", "Remaining"], ["a@example.com", "3"]]);
  });
  test("columns are matched from their headings", () => {
    expect(guessColumns(["First Name", "Last Name", "Email Address", "Phone", "Pass Name", "Visits Remaining", "Next Billing Date", "Pass Expiration"]))
      .toEqual({ first_name: 0, last_name: 1, email: 2, phone: 3, pass: 4, credits: 5, next_billing_date: 6, credits_expire_on: 7 });
  });
  test("dates in the usual formats become calendar days; impossible dates are rejected", () => {
    expect(parseDate("2027-01-05")).toBe("2027-01-05");
    expect(parseDate("1/5/2027")).toBe("2027-01-05");
    expect(parseDate("01/05/27")).toBe("2027-01-05");
    expect(parseDate("Jan 5, 2027")).toBe("2027-01-05");
    expect(parseDate("5 January 2027")).toBe("2027-01-05");
    expect(parseDate("2027-01-05T14:00:00Z")).toBe("2027-01-05");
    expect(parseDate("2/30/2027")).toBeNull();
    expect(parseDate("soon")).toBeNull();
  });
  test("pass names suggest a plan", () => {
    expect(guessPlan("VIP Unlimited Monthly")).toBe("drake_longevity_four_week");
    expect(guessPlan("Gold Membership (8 classes)")).toBe("drake_foundation_four_week");
    expect(guessPlan("10 Class Pass")).toBe("pack");
    expect(guessPlan("2-Class Intro Experience")).toBe("skip");
  });
});

describe("who is carried over", () => {
  const today = "2026-12-10";
  const columns = { email: 0, full_name: 1, pass: 2, credits: 3, next_billing_date: 4, credits_expire_on: 5 };
  const build = (rows: string[][]) => buildImportRows(rows, columns, guessPlan, today);

  test("a Foundation member keeps remaining classes and renewal date; an Unlimited member carries no class count", () => {
    const [gold, vip] = build([["Gold@Example.com", "Pat Q Smith", "Gold Membership", "5 of 8", "12/28/2026", ""], ["vip@example.com", "Sam Lee", "VIP Unlimited", "Unlimited", "2026-12-20", ""]]);
    expect(gold).toMatchObject({ email: "gold@example.com", first_name: "Pat", last_name: "Q Smith", plan_key: "drake_foundation_four_week", credits: 5, next_billing_date: "2026-12-28", credits_expire_on: null, problem: null });
    expect(vip).toMatchObject({ plan_key: "drake_longevity_four_week", credits: 0, next_billing_date: "2026-12-20", problem: null });
  });
  test("a class pack carries its classes and expiry, with no billing date", () => {
    const [pack] = build([["pack@example.com", "Lee", "10 Class Pass", "4", "", "3/1/2027"]]);
    expect(pack).toMatchObject({ plan_key: null, credits: 4, next_billing_date: null, credits_expire_on: "2027-03-01", problem: null });
  });
  test("rows that cannot be carried over say why", () => {
    const problems = build([
      ["not-an-email", "A", "Gold", "3", "12/28/2026", ""],
      ["m@example.com", "B", "Gold", "3", "", ""],
      ["m2@example.com", "C", "Gold", "3", "12/01/2026", ""],
      ["m3@example.com", "D", "Gold", "3", "6/1/2027", ""],
      ["p@example.com", "E", "10 Class Pass", "0", "", ""],
      ["p2@example.com", "F", "10 Class Pass", "3", "", "11/30/2026"],
      ["i@example.com", "G", "Intro", "2", "", ""],
      ["ok@example.com", "H", "Gold", "3", "12/28/2026", ""],
      ["OK@example.com", "H again", "Gold", "3", "12/28/2026", ""],
    ]).map(row => row.problem);
    expect(problems).toEqual([
      "Email address is missing or not valid", "Next billing date is missing", "Next billing date is in the past", "Next billing date is more than 3 months away",
      "No classes remaining to carry over", "These classes have already expired", "Not carried over (this pass type is skipped)", null, "Listed more than once in this file",
    ]);
  });
});

describe('PunchPass lifetime class count', () => {
  test('reads "Total Visits" as classes attended, not classes remaining', () => {
    const columns = guessColumns(['Email', 'Pass', 'Remaining', 'Total Visits']);
    expect(columns.prior_classes).toBe(3);
    expect(columns.credits).toBe(2);
    const [row] = buildImportRows([['a@b.co', '10 Class Pack', '4', '98']], columns, () => 'pack', '2026-12-10');
    expect(row.prior_classes).toBe(98);
    expect(row.credits).toBe(4);
  });
});

test("PunchPass active passes export reads punches left, not dollar value", () => {
  const cols = guessColumns(["Last Name","First Name","Customer Email","Pass","Active On","Expires On","Remaining Value","Punches Left"]);
  expect(cols.credits).toBe(7);
});

test("one-week new member special is not carried over as a membership", () => {
  expect(guessPlan("2025 NEW MEMBER SPECIAL!  One week unlimited classes for $50!")).toBe("skip");
});

describe("the two PunchPass exports", () => {
  const today = "2026-12-10";
  const run = (csv: string) => { const [h, ...rows] = parseCsv(csv); return buildImportRows(rows, guessColumns(h), guessPlan, today); };
  test("Active Memberships: Current Period Ends is the next charge, and an unpaid one is held back", () => {
    const rows = run('"Last Name","First Name","Phone","Customer Email","Membership","Started","Current Period Ends","Paid With","Status","# of Passes Issued","Renewals Left","Customer ID"\n"Crudup","Anna","1","anna@example.com","GOLD MEMBERSHIP 2027","2026-10-10","2027-01-01","Stripe","PAID","3","Until canceled","1"\n"Doe","Jo","1","jo@example.com","VIP Unlimited Membership","2026-10-10","2026-12-20","Stripe","Latest Pass UNPAID","3","Until canceled","2"');
    expect(rows[0]).toMatchObject({ plan_key: "drake_foundation_four_week", next_billing_date: "2027-01-01", credits: 0, problem: null });
    expect(rows[1].problem).toMatch(/unpaid/);
  });
  test("Active Passes: packs keep punches left, recurring memberships are left to the other file, prepaid bills when it ends", () => {
    const head = '"Last Name","First Name","Customer Email","Pass","Active On","Expires On","Remaining Value","Punches Left","Status"\n';
    const rows = run(head + '"A","B","pack@example.com","KB Strong 10 Pack","2026-11-01","2027-03-01","$99","4",""\n"C","D","gold@example.com","GOLD MEMBERSHIP 2027","2026-12-01","2026-12-29","$0","0",""\n"E","F","year@example.com","12-Month Up Front VIP","2026-01-15","2027-01-15","$0","0",""');
    expect(rows[0]).toMatchObject({ plan_key: null, credits: 4, credits_expire_on: "2027-03-01", next_billing_date: null, problem: null });
    expect(rows[1].problem).toMatch(/Active Memberships/);
    expect(rows[2]).toMatchObject({ plan_key: "drake_longevity_four_week", next_billing_date: "2027-01-15", problem: null });
  });
});
