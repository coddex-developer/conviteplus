import {test,expect} from "vitest";
import {allMatrix,effects,openings,selectedMatrix} from "./fixtures/invitation-matrix.mjs";
import {INVITATION_TEMPLATE_CATALOG,INVITATION_TEMPLATE_IDS,INVITATION_EFFECTS,INVITATION_OPENINGS,invitationDesignSchema} from "@/lib/invitation-design";
test("matrix enumerates every model, effect and opening without collisions",()=>{
 expect(effects).toEqual([...INVITATION_EFFECTS]);
 expect(openings).toEqual([...INVITATION_OPENINGS]);
 for(const opening of openings)expect(invitationDesignSchema.parse({opening}).opening).toBe(opening);
 expect(invitationDesignSchema.safeParse({opening:"unsupported-opening"}).success).toBe(false);
 const templates=[...new Set(allMatrix.map(f=>f.template))];
 expect(templates).toEqual(expect.arrayContaining(INVITATION_TEMPLATE_CATALOG.map(f=>f.id)));
 expect(new Set(templates)).toEqual(new Set(INVITATION_TEMPLATE_IDS));
 expect(allMatrix).toHaveLength(templates.length*effects.length*openings.length);
 expect(new Set(allMatrix.map(f=>f.id)).size).toBe(allMatrix.length);
 expect(new Set(allMatrix.map(f=>f.key)).size).toBe(allMatrix.length);
 for(const f of allMatrix)expect(f.id).toMatch(/^[a-f0-9]{24}$/);
 expect(selectedMatrix("pilot")).toHaveLength(9);
 expect(selectedMatrix("fireworks")).toHaveLength(templates.length*openings.length);
 expect(()=>selectedMatrix("invalid")).toThrow();
});
