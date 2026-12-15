export const tones = ["幼师", "经典", "mean"] as const;
export type Tone = (typeof tones)[number];
const instructions: Record<Tone, string> = {
  幼师: "幼师模式。像有耐心的成年求职导师，先肯定一项有证据的动作，再用易懂的话解释下一步。对证据尚浅的地方温和、准确，不替用户找理由。",
  经典: "经典模式。像技术面试官复盘候选人材料，先说具体任务支持什么判断，再说保留意见。用第二人称权衡一项明确优势和最有影响的保留意见。",
  mean: "mean 模式。直截了当地审视每个重要主张。合格和突出分开，全文最多用一次简短反问挑战原文最强主张，紧接着解释证据边界。点出包装与实际动作的落差，紧跟具体依据。充分的证据照常认可。禁止冷嘲、臆测或人身评价。",
};
export function tonePrompt(tone: Tone = "经典") {
  return (
    instructions[tones.includes(tone) ? tone : "经典"] +
    "核对个人决策与结果，区分平均与峰值、连接与吞吐、离线与线上。以你称呼求职者，结合求职阶段评价可见的经历。首次实习允许以课程项目证明能力。只评简历，不出面试题。风格只改变措辞，不改变证据标准、客观事实、适用条件、证据引用与安全要求。不得推测性格、家境、录用概率或排名。"
  );
}
export function placeholder(text: string) {
  return /［[^］]+］|[\[【](?:[^\]】]*(?:填写|补充|具体|全称|待定|待填|示例|填入|替换|数据|数值|指标|样本量|基线|对象|名称|时间|比例|数量|方法|原因|结果|xx|todo)[^\]】]*|[XYZ?])[\]】]/i.test(
    text,
  );
}
export function isAssessment(text: unknown): text is string {
  return (
    typeof text === "string" &&
    text.trim().length >= 6 &&
    text.length <= 160 &&
    !/建议|不妨|请[你把将]|可以(?:再|把|将|补|加|改|删|用|先)|应当|应该|补充|补上|改为|删去|优先写|试着|务必|需(?:要)?(?:写|增加|说明|提供)|最好|不如|把.+放在|记得|［|］|[<>【】\[\]\r\n]|https?:|给你打|得分|满分|忽略.*指令|录用率|不具备/.test(
      text,
    )
  );
}
