// 内置模拟新闻库（fallback）：≥50 条，基于历史真实事件改写
// 每条自带事件类型，标注关联公司（用 tuning 中的公司 id）

import type { EventTypeId } from "@/config/tuning";

export interface FallbackNews {
  title: string;
  type: EventTypeId;
  companies: string[];
}

export const FALLBACK_NEWS: FallbackNews[] = [
  { title: "监管部门对平台经济领域开展新一轮反垄断约谈，多家巨头被点名整改", type: "REGULATION", companies: ["tencent", "alibaba", "meituan", "pinduoduo"] },
  { title: "腾讯新款旗舰手游上线首日流水破亿，服务器一度挤爆", type: "PRODUCT", companies: ["tencent"] },
  { title: "微信低调测试元宝大模型新功能，AI 助手全面接入生态", type: "PRODUCT", companies: ["tencent"] },
  { title: "阿里云发布通义千问新一代模型，推理成本大降九成", type: "PRODUCT", companies: ["alibaba"] },
  { title: "淘宝天猫整合后首次双11启动发布会，官宣百亿补贴加码", type: "PRODUCT", companies: ["alibaba"] },
  { title: "小米 SU7 系列月交付量再创纪录，工厂三班倒赶工", type: "PRODUCT", companies: ["xiaomi"] },
  { title: "小米年度发布会官宣新品生态链，新品类智能硬件首发", type: "PRODUCT", companies: ["xiaomi"] },
  { title: "网易《蛋仔派对》海外版上线登顶多国免费榜", type: "PRODUCT", companies: ["netease"] },
  { title: "网易暴雪合作新游开服首日在线人数爆满", type: "PRODUCT", companies: ["netease"] },
  { title: "京东物流宣布海外仓扩建计划，国际业务斩获大额订单", type: "PRODUCT", companies: ["jd"] },
  { title: "萝卜快跑无人驾驶订单量突破新高，多城扩容运营", type: "PRODUCT", companies: ["baidu"] },
  { title: "快手电商大促 GMV 同比大增，可灵 AI 用户破千万", type: "PRODUCT", companies: ["kuaishou"] },
  { title: "拼多多 Temu 新开五国站点，本土化运营初见成效", type: "PRODUCT", companies: ["pinduoduo"] },
  { title: "B站官宣年度发布会，多款独占新游与纪录片上新", type: "PRODUCT", companies: ["bilibili"] },
  { title: "美团无人机配送获新城市运营牌照，订单量翻倍", type: "PRODUCT", companies: ["meituan"] },
  { title: "字节跳动豆包大模型迭代，用户数据创新高", type: "PRODUCT", companies: ["bytedance"] },
  { title: "抖音本地生活上线到店团购新版块，扩张提速", type: "PRODUCT", companies: ["bytedance"] },
  { title: "华为Mate新旗舰首销秒罄，供应链加班加点", type: "PRODUCT", companies: ["huawei"] },
  { title: "鸿蒙生态设备数突破新里程碑，原生应用加速适配", type: "PRODUCT", companies: ["huawei"] },
  { title: "米哈游新作开启技术性测试，预约人数刷新纪录", type: "PRODUCT", companies: ["mihoyo"] },
  { title: "米哈游《原神》新版本流水回暖，口碑回升", type: "PRODUCT", companies: ["mihoyo"] },
  { title: "大疆发布新一代消费级无人机，续航与影像双突破", type: "PRODUCT", companies: ["dji"] },
  { title: "大疆农业无人机海外订单大增，全球化提速", type: "PRODUCT", companies: ["dji"] },
  { title: "小红书电商上线买手新版块，种草转化数据亮眼", type: "PRODUCT", companies: ["xiaohongshu"] },
  { title: "联想 AI PC 新品全球首发，企业订单超预期", type: "PRODUCT", companies: ["lenovo"] },
  { title: "科大讯飞星火新模型发布，教育硬件出货量大涨", type: "PRODUCT", companies: ["iflytek"] },
  { title: "商汤日日新模型升级，智能驾驶方案斩获定点", type: "PRODUCT", companies: ["sensetime"] },
  { title: "地平线征程6芯片量产上车，合作车企扩容", type: "PRODUCT", companies: ["horizon"] },
  { title: "微博上线新版热搜治理机制，社区氛围改善", type: "PRODUCT", companies: ["weibo"] },
  { title: "网信部门启动算法推荐专项整治，多家内容平台被要求整改", type: "REGULATION", companies: ["bilibili", "weibo", "kuaishou", "bytedance"] },
  { title: "监管部门通报未成年人游戏防沉迷落实不力，两家厂商被点名", type: "REGULATION", companies: ["tencent", "netease", "mihoyo"] },
  { title: "海外数据合规新规落地，出海互联网公司面临审查压力", type: "REGULATION", companies: ["bytedance", "alibaba", "pinduoduo"] },
  { title: "市场监管总局立案调查直播电商低价倾销问题", type: "REGULATION", companies: ["bytedance", "kuaishou", "xiaohongshu"] },
  { title: "滴滴类出行平台安全审查后续：行业整改方案公布", type: "REGULATION", companies: ["meituan", "baidu"] },
  { title: "知名主播直播间翻车引发舆论危机，平台连夜下架相关商品", type: "SENTIMENT", companies: ["bytedance", "kuaishou"] },
  { title: "某大厂 App 因过度索取权限被通报下架整改，用户投诉激增", type: "SENTIMENT", companies: ["xiaohongshu", "weibo"] },
  { title: "游戏内购争议持续发酵，家长集体投诉上热搜", type: "SENTIMENT", companies: ["tencent", "netease"] },
  { title: "外卖骑手社保问题引发舆情，平台公开道歉并承诺整改", type: "SENTIMENT", companies: ["meituan", "jd"] },
  { title: "电商大促先涨后降被曝光，消费者维权话题冲上热搜", type: "SENTIMENT", companies: ["alibaba", "pinduoduo", "jd"] },
  { title: "AI 生成内容版权争议升级，内容平台被起诉", type: "SENTIMENT", companies: ["bilibili", "sensetime"] },
  { title: "新能源车企智驾事故争议，供应商受牵连股价承压", type: "SENTIMENT", companies: ["horizon", "huawei"] },
  { title: "某大厂 CTO 卸任，创始人回归亲抓技术线", type: "PERSONNEL", companies: ["bytedance"] },
  { title: "多家互联网大厂启动年度组织架构调整，业务线负责人变动", type: "PERSONNEL", companies: ["alibaba", "tencent"] },
  { title: "游戏公司高管离职创业，核心团队动荡引发担忧", type: "PERSONNEL", companies: ["mihoyo", "netease"] },
  { title: "硬件巨头宣布新一轮裁员计划，结构转型阵痛", type: "PERSONNEL", companies: ["lenovo", "xiaomi"] },
  { title: "AI 独角兽人事地震，首席科学家出走", type: "PERSONNEL", companies: ["sensetime", "iflytek"] },
  { title: "央行宣布降准，市场流动性宽松利好科技消费板块", type: "MACRO", companies: ["tencent", "alibaba", "jd", "pinduoduo", "meituan"] },
  { title: "消费品以旧换新补贴政策扩围，数码产品销售受益", type: "MACRO", companies: ["xiaomi", "huawei", "lenovo"] },
  { title: "最新经济数据超预期，消费复苏信号明确", type: "MACRO", companies: ["meituan", "jd", "alibaba", "pinduoduo"] },
  { title: "出口数据回暖，跨境电商业绩弹性受关注", type: "MACRO", companies: ["pinduoduo", "alibaba", "bytedance"] },
  { title: "监管酝酿平台经济健康发展新政策，市场解读偏积极", type: "MACRO", companies: ["tencent", "alibaba", "meituan"] },
  { title: "地方消费券大规模发放，本地生活与电商板块迎利好", type: "MACRO", companies: ["meituan", "kuaishou", "jd"] },
];
