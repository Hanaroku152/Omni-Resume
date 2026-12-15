import employers from "./employers.json";

// Local product policy. Only match the employer at the start of a work heading.
type Tier = keyof typeof employers;
const aliases: Record<string, string[]> = {
  字节跳动: ["字节", "TikTok", "抖音集团", "北京字节跳动", "火山引擎"],
  腾讯: [
    "腾讯云",
    "腾讯视频",
    "腾讯音乐",
    "深圳市腾讯计算机系统",
    "腾讯 AI Lab",
  ],
  阿里巴巴: ["阿里云", "阿里", "阿里巴巴达摩院", "Alibaba Cloud"],
  Google: ["Google DeepMind", "DeepMind", "Google Cloud"],
  Microsoft: ["Microsoft Research", "微软亚洲研究院", "MSRA"],
  拼多多集团: ["拼多多", "Temu"],
  百度: ["百度智能云"],
  美团: ["美团优选"],
  哔哩哔哩: ["B站"],
  智谱: ["智谱AI", "智谱华章"],
  小鹏汽车: ["小鹏"],
  月之暗面: ["Moonshot AI"],
  蚂蚁集团: ["Ant Group"],
  快手: ["北京快手"],
};
const normalize = (s: string) =>
  s.normalize("NFKC").replace(/\*\*/g, "").trim().toLowerCase();
const names = (Object.keys(employers) as Tier[])
  .flatMap((tier) =>
    employers[tier].flatMap((row) => {
      const [name, ...aka] = row.split("|");
      return [name, ...aka, ...(aliases[name] ?? [])].map((alias) => ({
        name,
        tier,
        alias: normalize(alias),
      }));
    }),
  )
  .sort((a, b) => b.alias.length - a.alias.length);

type Specialty = [string[], RegExp, RegExp, RegExp, string];
// Require the chosen role, a matching team or position, and concrete tasks.
const specialties: Specialty[] = [
  [
    ["米哈游", "鹰角网络", "莉莉丝", "叠纸", "西山居", "网易"],
    /游戏|客户端|后端|图形/,
    /游戏|引擎|渲染|战斗|Unity|Unreal/i,
    /战斗系统|渲染管线|帧同步|游戏服务端|着色器|Shader|物理引擎/i,
    "游戏研发",
  ],
  [
    ["PingCAP", "OceanBase", "SelectDB"],
    /数据库|后端|基础架构|数据工程/,
    /数据库|存储引擎|内核|优化器|分布式存储|TiDB|TiKV/i,
    /事务引擎|执行计划|查询优化|分布式事务|存储引擎|SQL 解析|Raft|MVCC|LSM/i,
    "数据库内核",
  ],
  [
    ["宇树科技", "智元机器人"],
    /机器人|控制算法|计算机视觉|具身智能|嵌入式/,
    /机器人|运动控制|具身智能|感知算法/,
    /步态|机器人控制|轨迹规划|运动控制|关节控制|定位建图|SLAM/i,
    "机器人研发",
  ],
  [
    ["大疆"],
    /嵌入式|飞控|无人机/,
    /嵌入式|飞控|固件|无人机/,
    /飞控|固件|驱动|传感器融合|RTOS|单片机/i,
    "飞控与嵌入式",
  ],
  [
    ["月之暗面", "智谱", "MiniMax", "阶跃星辰", "百川智能", "面壁智能"],
    /大模型|AI Infra|Agent|智能体|自然语言处理/i,
    /模型训练|推理引擎|预训练|后训练|模型算法|强化学习|AI Infra/i,
    /预训练|后训练|并行训练|推理引擎|算子优化|强化学习|推理加速|分布式训练|KV Cache/i,
    "模型训练与推理",
  ],
];
export function classifyEmployer(
  raw: string,
  group: string,
  role: string,
  tasks: string,
) {
  const header = normalize(raw);
  if (
    /外包|派遣|驻场|驻点|校园大使|供应商|培训|服务商|校企合作|联合项目|模拟实习|虚拟实习|客户项目|外派/.test(
      header + group,
    )
  )
    return;
  const org = header.split(/[|｜]/)[0].trim();
  if (
    /接入|调用|仿制|仿写|开源贡献|接口对接|集成|客户(?!端)|仿真|(?:^|\s)(?:api|sdk)(?:\s|$)/i.test(
      org,
    )
  )
    return;
  const match = names.find(
    ({ alias }) =>
      org.startsWith(alias) &&
      /^(?:(?:集团|网络科技|信息技术|科技|控股|软件|技术|网络|中国|\(中国\)|有限责任公司|股份有限公司|有限公司|公司))*(?:$|[\s·(\-/—,，:：])/.test(
        org.slice(alias.length),
      ),
  );
  if (!match) {
    if (
      /^(上海人工智能实验室|北京智源人工智能研究院)(?:$|[\s·(\-/—])/.test(org)
    )
      return { platform: "研究机构" };
    if (/^(中型(?:软件|科技|互联网)?(?:企业|公司)|中厂)(?:$|\s)/.test(org))
      return { platform: "B" };
    return;
  }
  const { tier, name } = match;
  const special =
    tier !== "S+" &&
    specialties.find(
      ([companies, target, team, work]) =>
        companies.includes(name) &&
        target.test(role) &&
        team.test(header) &&
        work.test(tasks),
    );
  const platform = special ? (tier === "A" ? "S" : "S+") : tier;
  return {
    platform,
    employer: name,
    promotion: special
      ? special[4] + "岗位匹配，" + tier + " → " + platform
      : undefined,
  };
}
