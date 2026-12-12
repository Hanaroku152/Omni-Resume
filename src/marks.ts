import { companyIcons } from "./render";

export type Mark = {
  id: string;
  title: string;
  group: string;
  terms: string;
  src?: string;
};
export type Selection = { key: string; src?: string; title?: string };
const names: Record<string, string> = {
  tju: "天津大学校徽 天大 天津大学 tianjin tianjindaxue tjdx",
  bytedance: "字节跳动 字节 明日抖动 宇宙厂",
  tencent: "腾讯 鹅厂 企鹅科技",
  wechat: "微信 微信支付 weixin",
  wecom: "企业微信 企微 企业微言",
  qq: "QQ 腾讯 企鹅",
  tiktok: "TikTok 抖音 国际版 taktik",
  kuaishou: "快手 慢脚 老铁厂",
  bilibili: "哔哩哔哩 b站 哔站",
  alibaba: "阿里巴巴 阿里 淘系",
  alibabacloud: "阿里云 aliyun",
  alipay: "支付宝 蚂蚁",
  taobao: "淘宝",
  meituan: "美团 美团外卖",
  baidu: "百度",
  huawei: "华为 菊厂",
  xiaomi: "小米 米厂",
  xiaohongshu: "小红书 rednote 薯厂",
  zhihu: "知乎",
  neteasecloudmusic: "网易云音乐 网易",
  jd: "京东",
  tencenthy: "腾讯混元",
  dji: "大疆",
  byd: "比亚迪",
  lenovo: "联想",
  oppo: "OPPO",
  vivo: "vivo",
  weibo: "微博 新浪",
  douban: "豆瓣",
  apple: "Apple 苹果",
  nvidia: "NVIDIA 英伟达",
  google: "Google 谷歌",
  tesla: "Tesla 特斯拉",
  samsung: "Samsung 三星",
  meta: "Meta 脸书",
  amazon: "Amazon 亚马逊",
  microsoft: "Microsoft 微软",
  openai: "OpenAI",
  claude: "Claude",
  deepseek: "DeepSeek 深度求索",
  qwen: "Qwen 通义千问 千问 阿里",
  qwencode: "Qwen\u00a0Code 通义灵码 千问",
  minimax: "MiniMax 小大 稀宇",
  moonshot: "月之暗面 Kimi",
  kimi: "Kimi 月之暗面",
  zhipu: "智谱 智谱清言 glm",
  doubao: "豆包 字节跳动",
  coze: "扣子 字节跳动",
  volcengine: "火山引擎 字节",
  kling: "可灵 快手",
  hunyuan: "混元 腾讯",
  wenxin: "文心一言 百度",
  siliconcloud: "硅基流动",
  stepfun: "阶跃星辰",
  mistral: "Mistral",
  baichuan: "百川智能",
  gemini: "Gemini 谷歌",
  github: "GitHub 代码托管",
  docker: "Docker 容器",
  python: "Python",
  gitee: "Gitee 码云",
  leetcode: "LeetCode 力扣",
  linux: "Linux",
  apache: "Apache",
  huggingface: "Hugging\u00a0Face 抱抱脸",
};
const tech = new Set(
  "github gitlab gitee git docker kubernetes redis mysql postgresql spring springboot java openjdk python rust javascript go react vuejs angular vite nodedotjs linux apache apachekafka typescript dotnet c cplusplus html5 css swift android flutter php kotlin leetcode codeforces tensorflow pytorch npm mongodb nginx elasticsearch ubuntu debian figma nextdotjs graphql django laravel webpack tailwindcss huggingface langchain ollama".split(
    " ",
  ),
);
const companies = new Set(
  "bytedance tencent alibaba alibabacloud baidu huawei xiaomi wechat wecom qq tiktok kuaishou bilibili".split(
    " ",
  ),
);
export const normalize = (s: string) =>
  s.toLowerCase().replace(/[\s.·_-]/g, "");
function brand(id: string, name: string, group: string, src?: string): Mark {
  const [local, ...aliases] = (names[id] || "").split(" ");
  const title = local?.replaceAll("\u00a0", " ") || name;
  return {
    id,
    title,
    src,
    terms: [id, name, title, ...aliases].map(normalize).join(" "),
    group:
      id === "tju"
        ? "高校"
        : companies.has(id)
          ? "品牌"
          : tech.has(id)
            ? "技术"
            : group,
  };
}
export const builtins = Object.entries(companyIcons).map(([id, icon]) =>
  brand(id, icon.title, "AI"),
);
export async function loadMarks() {
  const load = async (path: string): Promise<string[][]> => {
    const response = await fetch(import.meta.env.BASE_URL + path);
    if (!response.ok) throw Error();
    return response.json();
  };
  const [schools, brands] = await Promise.all([
    load("crests/index.json"),
    load("marks/index.json"),
  ]);
  return [
    ...builtins,
    ...schools.map(([key, title, terms]) => ({
      id: "uni" + key,
      title,
      terms,
      group: "高校",
      src: import.meta.env.BASE_URL + "crests/" + key + ".png",
    })),
    ...brands
      .filter(([id]) => !Object.hasOwn(companyIcons, id))
      .map(([id, name, group]) =>
        brand(
          id,
          name,
          group,
          import.meta.env.BASE_URL + "marks/" + id + ".svg",
        ),
      ),
  ];
}
const popular =
  "tju tencent wecom kuaishou bytedance tiktok wechat alibaba meituan huawei xiaomi bilibili baidu xiaohongshu qq github deepseek minimax qwen claude openai docker python".split(
    " ",
  );
export function findMarks(
  marks: Mark[],
  query: string,
  group: string,
  recent: string[],
  line: string,
) {
  const q = normalize(query),
    context = normalize(line.replace(/:[a-z]+:/g, ""));
  const rank = (m: Mark) => {
    if (group === "最近") return recent.indexOf(m.id);
    if (q)
      return normalize(m.title) === q || m.terms.split(" ").includes(q)
        ? 0
        : m.terms.startsWith(q) || normalize(m.title).startsWith(q)
          ? 1
          : 2;
    if (context) {
      const matched = m.terms
        .split(" ")
        .filter(
          (t) =>
            t.length >= 2 &&
            context.includes(t) &&
            /[a-z\u4e00-\u9fff]/.test(t),
        );
      if (matched.length)
        return -100 - Math.max(...matched.map((t) => t.length));
    }
    if (recent.includes(m.id)) return recent.indexOf(m.id) - 50;
    const i = popular.indexOf(m.id);
    return i < 0 ? 100 : i;
  };
  return marks
    .filter(
      (m) =>
        (group === "全部" ||
          (group === "最近" ? recent.includes(m.id) : group === m.group)) &&
        (!q || m.terms.includes(q)),
    )
    .map((m) => ({ m, rank: rank(m) }))
    .sort((a, b) => a.rank - b.rank)
    .map((x) => x.m);
}

// Rasterize once, trim transparent margins, and embed a portable square in the draft.
export async function snapshotMark(
  src: string,
  mono: boolean,
  leftSeal = false,
) {
  const image = new Image(192, 192);
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 192;
  const ctx = canvas.getContext("2d")!;
  const ratio =
    192 /
    (leftSeal
      ? image.naturalHeight
      : Math.max(image.naturalWidth, image.naturalHeight));
  ctx.drawImage(
    image,
    0,
    0,
    image.naturalWidth * ratio,
    image.naturalHeight * ratio,
  );
  const pixels = ctx.getImageData(0, 0, 192, 192);
  let left = 192,
    top = 192,
    right = -1,
    bottom = -1;
  for (let i = 0; i < 192 * 192; i++) {
    const p = i * 4;
    if (pixels.data[p + 3] < 12) continue;
    const x = i % 192,
      y = Math.floor(i / 192);
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
    if (mono) {
      const value = Math.round(
        pixels.data[p] * 0.299 +
          pixels.data[p + 1] * 0.587 +
          pixels.data[p + 2] * 0.114,
      );
      pixels.data.fill(value, p, p + 3);
    }
  }
  if (right < 0) throw Error();
  if (mono) ctx.putImageData(pixels, 0, 0);
  const result = document.createElement("canvas");
  result.width = result.height = 128;
  const w = right - left + 1,
    h = bottom - top + 1,
    s = 124 / Math.max(w, h);
  result
    .getContext("2d")!
    .drawImage(
      canvas,
      left,
      top,
      w,
      h,
      (128 - w * s) / 2,
      (128 - h * s) / 2,
      w * s,
      h * s,
    );
  return result.toDataURL("image/png");
}
