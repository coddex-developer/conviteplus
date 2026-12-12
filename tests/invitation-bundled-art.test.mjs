import assert from "node:assert/strict";
import {existsSync, readFileSync} from "node:fs";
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

test("Pintadinha models use high resolution bundled WebP art and preserve legacy paths",()=>{
  for(const suffix of ["quintal","bolo"]){
    const id = "galinha-pintadinha-"+suffix;
    const item = INVITATION_TEMPLATE_CATALOG.find(t=>t.id===id);
    assert.ok(item,id);
    const legacy = "/invite-assets/infantil/"+id+".svg";
    assert.equal(item.photo,"/invite-assets/infantil/"+id+".webp");
    assert.ok(validOrganizerImage(item.photo));
    assert.ok(validOrganizerImage(legacy));
    assert.ok(existsSync("public"+legacy));
    const bytes = readFileSync("public"+item.photo);
    assert.equal(bytes.toString("ascii",0,4),"RIFF");
    assert.equal(bytes.toString("ascii",8,12),"WEBP");
    assert.ok(bytes.length>80000);
  }
});
