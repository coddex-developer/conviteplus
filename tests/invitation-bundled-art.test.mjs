import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {test} from "vitest";
import {validOrganizerImage} from "@/lib/event-schema";
import {INVITATION_TEMPLATE_CATALOG} from "@/lib/invitation-design";
test("all bundled default images are publishable and local SVGs use an exact allowlist",()=>{
  for(const item of INVITATION_TEMPLATE_CATALOG){
    assert.ok(validOrganizerImage(item.photo),item.photo);
    assert.ok(existsSync("public"+item.photo),item.photo);
  }
  for(const image of ["/invite-assets/colecao/arbitrary.svg","/invite-assets/infantil/../natal.svg","/uploads/unsafe.svg","javascript:alert(1)"]) assert.equal(validOrganizerImage(image),false,image);
});
