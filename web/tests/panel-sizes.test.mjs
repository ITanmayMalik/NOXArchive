import test from "node:test";
import assert from "node:assert/strict";
import {readPanelSizes,panelBounds,clampPanelSize} from "../dist/features/panel-sizes.js";

test("panel preferences reject malformed values and clamp finite stored widths",()=>{
  for(const raw of [null,"broken","null",'{"workspace":"300","conversations":null}'])assert.deepEqual(readPanelSizes(raw),{workspace:232,conversations:300});
  assert.deepEqual(readPanelSizes('{"workspace":99999,"conversations":-9}'),{workspace:320,conversations:220});
});
test("resizing reserves a usable message pane at narrower desktop widths",()=>{
  for(const viewport of [761,768,900,1024,1440]){
    const workspace=clampPanelSize(320,panelBounds("workspace",viewport));
    const conversation=clampPanelSize(420,panelBounds("conversations",viewport,workspace));
    assert(workspace>=200);assert(conversation>=220);assert(viewport-workspace-conversation-40>=260);
  }
});
test("responsive constraints leave the saved desktop preference intact",()=>{
  const preferred=readPanelSizes('{"workspace":300,"conversations":400}');
  assert.equal(clampPanelSize(preferred.workspace,panelBounds("workspace",768)),246);
  assert.equal(clampPanelSize(preferred.workspace,panelBounds("workspace",1440)),300);
  assert.equal(preferred.conversations,400);
});
