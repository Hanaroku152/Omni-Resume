import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
test("勋章按经历叠放，点击展开每条依据",async({browser})=>{
  const page=await browser.newPage({viewport:{width:540,height:166},deviceScaleFactor:2,reducedMotion:"reduce"});
  const read=(path:string)=>readFileSync("src/eval/"+path,"utf8");
  await page.setContent('<style>'+read("honors.css")+'body{background:#fbfaf7;margin:0;container-type:inline-size}.awards button{animation:none}.awards{top:20px}</style><main></main>');
  await page.addScriptTag({content:read("honorIcon.js").replace("export function","function")+read("honors.js")+`
    function add(el,type,text,cls){const n=document.createElement(type);n.textContent=text||"";n.className=cls||"";el.append(n);return n}
    const lines=[["名企实习","work",3],["人气开源","star",2],["名校背景","school",1],["竞赛获奖","cup",1]].map(([name,symbol,count])=>({name,symbol,earned:1,max:1,reason:name,occurrences:count>1?["腾讯","美团","百度"].slice(0,count):undefined}));
    mountHonors(document.querySelector("main"),[],{lines});
  `});
  await expect(page.locator(".medal-count")).toHaveText(["×3","×2"]);
  await page.screenshot({path:test.info().outputPath("medal-stacks.png")});
  await page.locator(".awards button").first().click();
  await expect(page.locator(".honorSources li")).toHaveText(["腾讯","美团","百度"]);
  await expect(page.locator(".honor small")).toHaveText("附加分 +1 分");
  await page.locator(".honor .close").click();
  await page.addScriptTag({content:`
    document.querySelectorAll(".awards button").forEach((button,index)=>{
      const count=[1,2,3,5][index];
      button.innerHTML=honorIcon("example"+index,false,"work",true,count);
      button.append("名企实习");
    });
  `});
  await expect(page.locator(".awards .medal-count")).toHaveText(["×2","×3","×5"]);
  const layers=await page.locator(".awards svg").evaluateAll(icons=>icons.map(icon=>
    Array.from(icon.querySelectorAll("use"),layer=>layer.getAttribute("transform"))));
  expect(layers.map(l=>l.length)).toEqual([0,1,2,2]);
  expect(layers[3]).toEqual(layers[2]);
  await page.mouse.move(0,0);
  await page.locator(".awards").evaluate(async el=>{
    await Promise.all(el.getAnimations({subtree:true}).map(animation=>animation.finished));
  });
  await page.screenshot({path:test.info().outputPath("medal-counts.png")});
  await page.close();
});
