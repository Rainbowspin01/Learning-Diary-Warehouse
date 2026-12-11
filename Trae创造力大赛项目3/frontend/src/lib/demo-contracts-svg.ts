/**
 * High-fidelity simulated A4 contract sheets (840 x 1188) encoded as SVG data URIs.
 * All line y-coordinates are deterministically calculated so OCR highlight bboxes
 * and privacy shield mask_bboxes align to the exact pixel at any zoom scale.
 */

function toSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const FONT_FAMILY =
  "'Noto Serif SC', 'Songti SC', 'SimSun', 'PingFang SC', serif";

export const RENT_CONTRACT_PAGE1_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="840" height="1188" viewBox="0 0 840 1188">
  <defs>
    <linearGradient id="paper" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FDFDFB"/>
      <stop offset="100%" stop-color="#F6F5F0"/>
    </linearGradient>
    <filter id="shadow" x="-5%" y="-5%" width="110%" height="110%">
      <feDropShadow dx="0" dy="1" stdDeviation="1" flood-opacity="0.06"/>
    </filter>
  </defs>
  <rect width="840" height="1188" fill="url(#paper)"/>
  <rect x="34" y="34" width="772" height="1120" fill="none" stroke="#E5E2D9" stroke-width="1"/>
  <text x="720" y="64" font-family="monospace" font-size="11" fill="#9CA3AF">合同编号：ZJ-2026-08421</text>

  <text x="420" y="112" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="28" font-weight="700" fill="#111827" letter-spacing="4">房屋租赁合同（居间版）</text>
  <line x1="210" y1="128" x2="630" y2="128" stroke="#1F2937" stroke-width="1.5"/>

  <g font-family="${FONT_FAMILY}" font-size="15" fill="#1F2937">
    <text x="64" y="176"><tspan font-weight="700">甲方（出租方/二房东）：</tspan>赵建国    联系电话：13800138921</text>
    <text x="64" y="210"><tspan font-weight="700">乙方（承租方）：</tspan>林晓雨    身份证号：320106200108154229</text>
    <text x="64" y="244"><tspan font-weight="700">租赁房屋地址：</tspan>上海市浦东新区张江路888弄12号楼502室</text>
  </g>

  <line x1="64" y1="268" x2="776" y2="268" stroke="#D1D5DB" stroke-width="1"/>

  <g font-family="${FONT_FAMILY}" font-size="15.5" fill="#1F2937">
    <text x="64" y="308" font-weight="700">第一条 租赁期限与租金支付</text>
    <text x="64" y="340">1.1 租期自 2026 年 7 月 1 日起至 2027 年 6 月 30 日止，共计 12 个月。</text>
    <text x="64" y="372">1.2 月租金人民币 3,200 元，按“押一付三”方式支付，押金为人民币 3,200 元。</text>

    <text x="64" y="424" font-weight="700">第二条 押金与提前退租责任</text>
    <text x="64" y="458">2.1 租期内乙方因任何原因提前退租的，所交押金一律不予退还，且乙方须另行</text>
    <text x="64" y="490">向甲方支付相当于两个月租金（即 200%）的违约金，甲方有权直接扣留屋内物品。</text>

    <text x="64" y="544" font-weight="700">第三条 租金调整与房屋收回</text>
    <text x="64" y="578">3.1 租赁期间，甲方有权根据市场行情单方面上调租金，涨幅不超过 15%，乙方</text>
    <text x="64" y="610">须在收到口头或微信通知后 7 日内补足差额，否则视为乙方违约。</text>

    <text x="64" y="664" font-weight="700">第四条 房屋维修与费用承担</text>
    <text x="64" y="698">4.1 租期内房屋主体、水管电路及空调洗衣机等全部家电设施的维修费用，无论</text>
    <text x="64" y="730">是否属于自然老化损耗，均由乙方全额承担，退租时须另缴 800 元强制保洁折旧费。</text>

    <text x="64" y="784" font-weight="700">第五条 合法居住与转租约定</text>
    <text x="64" y="818">5.1 甲方保证所出租房屋具备合法出租权，租期内不得无故进入乙方居住空间，</text>
    <text x="64" y="850">如需检修应至少提前 24 小时征得乙方书面同意。</text>

    <text x="64" y="904" font-weight="700">第六条 其他</text>
    <text x="64" y="938">6.1 本合同一式两份，甲乙双方签字盖章后生效。最终解释权归甲方所有。</text>
  </g>

  <g font-family="${FONT_FAMILY}" font-size="14.5" fill="#374151">
    <text x="84" y="1028">甲方（签章）：赵建国</text>
    <text x="84" y="1062">日期：2026 年 6 月 28 日</text>
    <text x="460" y="1028">乙方（签字）：____________</text>
    <text x="460" y="1062">日期：2026 年 ____ 月 ____ 日</text>
  </g>

  <!-- Simulated Red Company Stamp -->
  <g transform="translate(225, 1025) rotate(-14)" opacity="0.72">
    <circle cx="0" cy="0" r="52" fill="none" stroke="#B91C1C" stroke-width="3"/>
    <circle cx="0" cy="0" r="46" fill="none" stroke="#B91C1C" stroke-width="1"/>
    <text x="0" y="-12" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="11" font-weight="700" fill="#B91C1C">安居优家置业代理</text>
    <text x="0" y="8" text-anchor="middle" font-size="22" fill="#B91C1C">★</text>
    <text x="0" y="28" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="10" font-weight="700" fill="#B91C1C">合同专用章</text>
  </g>
</svg>
`);

export const LABOR_CONTRACT_PAGE1_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="840" height="1188" viewBox="0 0 840 1188">
  <defs>
    <linearGradient id="paper2" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FDFDFB"/>
      <stop offset="100%" stop-color="#F5F4EF"/>
    </linearGradient>
  </defs>
  <rect width="840" height="1188" fill="url(#paper2)"/>
  <rect x="34" y="34" width="772" height="1120" fill="none" stroke="#E5E2D9" stroke-width="1"/>
  <text x="700" y="64" font-family="monospace" font-size="11" fill="#9CA3AF">编号：HR-2026-3094</text>

  <text x="420" y="112" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="26" font-weight="700" fill="#111827" letter-spacing="3">应届生入职培养与劳动协议</text>
  <line x1="190" y1="128" x2="650" y2="128" stroke="#1F2937" stroke-width="1.5"/>

  <g font-family="${FONT_FAMILY}" font-size="15" fill="#1F2937">
    <text x="64" y="176"><tspan font-weight="700">甲方（用人单位）：</tspan>星辰智汇信息科技有限公司    联系人：周经理</text>
    <text x="64" y="210"><tspan font-weight="700">乙方（入职员工）：</tspan>陈思远    手机号：13912345678</text>
    <text x="64" y="244"><tspan font-weight="700">身份证号码：</tspan>440304200205193317    银行卡号：6222021001123456789</text>
  </g>

  <line x1="64" y1="268" x2="776" y2="268" stroke="#D1D5DB" stroke-width="1"/>

  <g font-family="${FONT_FAMILY}" font-size="15.5" fill="#1F2937">
    <text x="64" y="308" font-weight="700">第一条 合同期限与试用期</text>
    <text x="64" y="342">1.1 本协议期限为 1 年。其中试用期为 6 个月，试用期内公司仅发放基本生活</text>
    <text x="64" y="374">补贴 2,400 元/月，且试用期内暂不缴纳社会保险与住房公积金。</text>

    <text x="64" y="428" font-weight="700">第二条 岗前技能培训与服务期（重点）</text>
    <text x="64" y="462">2.1 乙方入职须参加甲方指定合作机构 3 个月岗前实训，培训费 19,800 元由</text>
    <text x="64" y="494">乙方通过“优学分期”办理个人消费贷款支付；未满 3 年离职须赔偿 50,000 元。</text>

    <text x="64" y="548" font-weight="700">第三条 竞业限制与违约责任</text>
    <text x="64" y="582">3.1 乙方离职后 2 年内不得入职任何互联网或软件行业企业，甲方无需向乙方</text>
    <text x="64" y="614">支付竞业限制经济补偿金，违约须按年薪 5 倍承担赔偿责任。</text>

    <text x="64" y="668" font-weight="700">第四条 薪资发放与法定节假日</text>
    <text x="64" y="702">4.1 甲方于每月 10 日前以银行转账方式足额发放上月工资，并依法保障乙方</text>
    <text x="64" y="734">享有国家法定节假日、婚假及带薪年休假。</text>

    <text x="64" y="788" font-weight="700">第五条 附则</text>
    <text x="64" y="822">5.1 乙方须将毕业证原件交由甲方人事部保管至服务期满。</text>
  </g>

  <g font-family="${FONT_FAMILY}" font-size="14.5" fill="#374151">
    <text x="84" y="998">甲方（盖章）：星辰智汇信息科技有限公司</text>
    <text x="460" y="998">乙方（签字）：____________</text>
  </g>

  <g transform="translate(260, 990) rotate(12)" opacity="0.72">
    <circle cx="0" cy="0" r="50" fill="none" stroke="#B91C1C" stroke-width="3"/>
    <text x="0" y="-10" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="10.5" font-weight="700" fill="#B91C1C">星辰智汇信息科技</text>
    <text x="0" y="8" text-anchor="middle" font-size="20" fill="#B91C1C">★</text>
    <text x="0" y="26" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="10" font-weight="700" fill="#B91C1C">人事专用章</text>
  </g>
</svg>
`);

export const GIG_CONTRACT_PAGE1_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="840" height="1188" viewBox="0 0 840 1188">
  <defs>
    <linearGradient id="paper3" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FDFDFB"/>
      <stop offset="100%" stop-color="#F6F5F0"/>
    </linearGradient>
  </defs>
  <rect width="840" height="1188" fill="url(#paper3)"/>
  <rect x="34" y="34" width="772" height="1120" fill="none" stroke="#E5E2D9" stroke-width="1"/>
  <text x="690" y="64" font-family="monospace" font-size="11" fill="#9CA3AF">协议号：PS-2026-5519</text>

  <text x="420" y="112" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="26" font-weight="700" fill="#111827" letter-spacing="3">同城即时配送承揽合作协议</text>
  <line x1="190" y1="128" x2="650" y2="128" stroke="#1F2937" stroke-width="1.5"/>

  <g font-family="${FONT_FAMILY}" font-size="15" fill="#1F2937">
    <text x="64" y="176"><tspan font-weight="700">甲方（外包站点）：</tspan>迅达众包物流服务有限公司</text>
    <text x="64" y="210"><tspan font-weight="700">乙方（配送合作方）：</tspan>王志强    联系电话：15098765432</text>
    <text x="64" y="244"><tspan font-weight="700">身份证号：</tspan>370203199711042116    常住地址：北京市朝阳区双桥路18号院3号楼</text>
  </g>

  <line x1="64" y1="268" x2="776" y2="268" stroke="#D1D5DB" stroke-width="1"/>

  <g font-family="${FONT_FAMILY}" font-size="15.5" fill="#1F2937">
    <text x="64" y="308" font-weight="700">第一条 合作关系与个体户注册</text>
    <text x="64" y="342">1.1 乙方须配合注册为个体工商户并与甲方建立平等商事承揽关系，双方不存</text>
    <text x="64" y="374">在任何劳动关系，乙方自愿放弃申请工伤认定与社保缴纳的全部权利。</text>

    <text x="64" y="428" font-weight="700">第二条 交通事故与人身伤害免责</text>
    <text x="64" y="462">2.1 配送途中发生的任何交通事故、人身伤亡或第三者财产损失，均由乙方自</text>
    <text x="64" y="494">行承担全部民事及刑事责任，甲方及配送平台概不承担任何连带赔偿责任。</text>

    <text x="64" y="548" font-weight="700">第三条 装备押金与配送费扣罚</text>
    <text x="64" y="582">3.1 乙方须缴纳电动车租赁及服装押金 1,500 元；若单月请假超 2 天或接到</text>
    <text x="64" y="614">客户差评，甲方有权单方扣除当月全部绩效并暂缓发放历史配送费 90 天。</text>

    <text x="64" y="668" font-weight="700">第四条 账单透明与申诉渠道</text>
    <text x="64" y="702">4.1 甲方应每日在骑手端 APP 实时公示每笔订单的基础配送费、距离补贴及</text>
    <text x="64" y="734">恶劣天气补贴明细，并提供 48 小时内线上人工复核通道。</text>
  </g>

  <g font-family="${FONT_FAMILY}" font-size="14.5" fill="#374151">
    <text x="84" y="988">甲方（盖章）：迅达众包物流服务有限公司</text>
    <text x="460" y="988">乙方（签字/按印）：____________</text>
  </g>

  <g transform="translate(260, 980) rotate(-10)" opacity="0.72">
    <circle cx="0" cy="0" r="50" fill="none" stroke="#B91C1C" stroke-width="3"/>
    <text x="0" y="-10" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="10.5" font-weight="700" fill="#B91C1C">迅达众包物流服务</text>
    <text x="0" y="8" text-anchor="middle" font-size="20" fill="#B91C1C">★</text>
    <text x="0" y="26" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="10" font-weight="700" fill="#B91C1C">站点业务章</text>
  </g>
</svg>
`);
