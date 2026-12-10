import { describe, expect, it } from "vitest";
import { diffEdit } from "@/lib/edit-requests";

const current = { description: "Old text", phone: "+12085550100", website: "https://gem.example", email: null, addressLine1: "1 Main St", addressLine2: null, postalCode: "83702", hours: { text: "Mon-Fri 9-5" } };
const same = { description: "Old text", phone: "(208) 555-0100", website: "gem.example", email: "", addressLine1: "1 Main St", addressLine2: "", postalCode: "83702", hoursText: "Mon-Fri 9-5" };

describe("owner edit requests", () => {
  it("returns only real changes, normalizing phone and website", () => {
    expect(diffEdit(current, same)).toEqual({ errors: {}, changes: {} });
    const r = diffEdit(current, { ...same, phone: "208-555-0199", hoursText: "", email: "Office@Gem.example" });
    expect(r.errors).toEqual({});
    expect(r.changes).toEqual({ phone: "+12085550199", hoursText: null, email: "office@gem.example" });
  });

  it("validates fields", () => {
    const r = diffEdit(current, { ...same, phone: "12", postalCode: "90210", email: "nope" });
    expect(Object.keys(r.errors).sort()).toEqual(["email", "phone", "postalCode"]);
  });
});
