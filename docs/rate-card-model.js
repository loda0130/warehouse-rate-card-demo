"use strict";

const rateCard = (() => {
  const countries = { DE: "德国", FR: "法国", CA: "加拿大", NL: "荷兰", ES: "西班牙" };
  const attributes = ["普货", "含电含磁", "液体", "香水", "电子烟", "刀具"];
  const templateLimit = 10;

  function parseTemplateId(input) {
    const digits = String(input ?? "").trim();
    const id = Number(digits);
    return /^\d+$/.test(digits) && Number.isSafeInteger(id) && id > 0 ? id : null;
  }

  function decimal(input) {
    const value = String(input ?? "").trim();
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return null;
    const [integer, fraction = ""] = value.split(".");
    return { units: BigInt(integer + fraction), scale: 10n ** BigInt(fraction.length) };
  }

  function compare(left, right) {
    const leftUnits = left.units * right.scale;
    const rightUnits = right.units * left.scale;
    return leftUnits < rightUnits ? -1 : leftUnits > rightUnits ? 1 : 0;
  }

  function add(left, right) {
    const scale = left.scale > right.scale ? left.scale : right.scale;
    return { units: left.units * (scale / left.scale) + right.units * (scale / right.scale), scale };
  }

  function formatMoney(numerator, denominator) {
    // Keep decimal inputs exact through the final half-up rounding to cents.
    const cents = (numerator * 200n + denominator) / (denominator * 2n);
    return String(cents / 100n) + "." + String(cents % 100n).padStart(2, "0");
  }

  function formatDecimal({ units, scale }, minimumPlaces = 0) {
    const places = String(scale).length - 1;
    const digits = String(units).padStart(places + 1, "0");
    const point = digits.length - places;
    const fraction = digits.slice(point).replace(/0+$/, "").padEnd(minimumPlaces, "0");
    return digits.slice(0, point) + (fraction ? "." + fraction : "");
  }

  function money(input) {
    const amount = decimal(input);
    return formatMoney(amount.units, amount.scale);
  }

  function validCommission(input) {
    const rate = decimal(input);
    return rate !== null && rate.units < 100n * rate.scale;
  }

  function validateRules(rules) {
    const groups = new Map();
    for (const [index, rule] of rules.entries()) {
      const fail = (message) => ({ index, message });
      if (!Object.hasOwn(countries, rule.country) || !attributes.includes(rule.attribute)) {
        return fail("请选择销售国家和物流属性。");
      }
      const lower = decimal(rule.lower);
      const upper = decimal(rule.upper);
      if (!lower || !upper || compare(lower, upper) >= 0) {
        return fail("请输入有效重量段，须满足 0 ≤ 下限 < 上限。");
      }
      if (![rule.item, rule.perKg, rule.operation].every(decimal)) {
        return fail("请填写三项非负费用，零费用填写 0。");
      }
      const key = rule.country + "/" + rule.attribute;
      const previous = groups.get(key) ?? [];
      const overlap = previous.find((range) => compare(lower, range.upper) < 0 && compare(upper, range.lower) > 0);
      if (overlap) return fail(`与第 ${overlap.index + 1} 行的同国同属性重量段重叠。`);
      previous.push({ lower, upper, index });
      groups.set(key, previous);
    }
    return null;
  }

  function quote(template, shipping, commission, { includeFees = false } = {}) {
    const weight = decimal(shipping.weight);
    if (!template) return { prompt: "请选择物流价卡模板。", rows: [] };
    if (!shipping.attribute) return { prompt: "请选择商品物流属性。", rows: [] };
    if (!weight || weight.units === 0n) return { prompt: "请输入大于 0 的计费重量（kg）。", rows: [] };
    if (!shipping.countries.length) return { prompt: "请至少选择一个可售国家。", rows: [] };
    const rate = decimal(commission);
    const percent = 100n * rate.scale;

    const rows = shipping.countries.map((country) => {
      const countryRules = template.rules.filter((rule) => rule.country === country);
      if (!countryRules.length) return { country, error: `${countries[country]}未包含在此模板内` };
      const attributeRules = countryRules.filter((rule) => rule.attribute === shipping.attribute);
      if (!attributeRules.length) return { country, error: `缺少「${shipping.attribute}」的费率规则` };
      const rule = attributeRules.find(({ lower, upper }) => (
        compare(weight, decimal(lower)) > 0 && compare(weight, decimal(upper)) <= 0
      ));
      if (!rule) return { country, error: "计费重量未落入任何重量段" };

      const item = decimal(rule.item);
      const perKg = decimal(rule.perKg);
      const operation = decimal(rule.operation);
      const shippingFee = { units: weight.units * perKg.units, scale: weight.scale * perKg.scale };
      const total = add(add(item, shippingFee), operation);
      const divisor = { units: percent - rate.units, scale: percent };
      const result = {
        country,
        range: `(${rule.lower}, ${rule.upper}]`,
        amount: formatMoney(total.units * divisor.scale, total.scale * divisor.units)
      };
      if (includeFees) {
        result.fees = {
          item: formatDecimal(item, 2),
          perKg: formatDecimal(perKg, 2),
          operation: formatDecimal(operation, 2),
          weightFee: formatDecimal(shippingFee, 2),
          subtotal: formatDecimal(total, 2),
          divisor: formatDecimal(divisor)
        };
      }
      return result;
    });
    return { prompt: "", rows };
  }

  const rule = (country, item, perKg, operation) => ({
    country, attribute: "普货", lower: "0", upper: "1", item, perKg, operation
  });
  const template = (id, name, rules, hidden = false) => ({ id, name, hidden, rules });
  const skus = () => [
    { code: "SKU-001", variant: "红色", price: "5.00", stock: "97", weight: "0.30" },
    { code: "SKU-002", variant: "蓝色", price: "5.00", stock: "100", weight: "0.35" }
  ];
  const product = (id, name, shipping, amounts) => ({
    id, name, listed: true, skus: skus(), shipping, amounts
  });

  const shops = [
    {
      id: "europe", name: "星桥海外仓", overseas: true, commission: "15",
      templates: [
        template(100001, "欧洲标准价卡", [rule("DE", "2.00", "4.00", "0.60"), rule("FR", "2.50", "5.00", "0.40")]),
        template(100002, "旧版欧洲价卡", [rule("DE", "3", "8", "1")], true),
        template(100003, "欧洲经济价卡", [rule("DE", "1", "3", "0.5"), rule("FR", "1.5", "4", "0.5")]),
        template(100004, "加拿大标准价卡", [rule("CA", "3.2", "6", "1")]),
        template(100005, "荷兰标准价卡", [rule("NL", "2", "5", "0.5")]),
        template(100006, "西班牙标准价卡", [rule("ES", "2.2", "5", "0.4")]),
        template(100007, "德国轻件价卡", [rule("DE", "1.5", "4", "0.5")]),
        template(100008, "法国轻件价卡", [rule("FR", "1.8", "5", "0.5")]),
        template(100009, "旧版加拿大价卡", [rule("CA", "4", "6", "1")], true)
      ],
      products: [
        product("P-001", "商品甲 · 折叠收纳袋", {
          mode: "template", templateId: 100001, weight: "0.30", attribute: "普货", countries: ["DE", "FR"]
        }, { DE: "10.00", FR: "15.00" }),
        product("P-002", "商品乙 · 旅行收纳盒", {
          countries: ["DE", "FR"], attribute: "普货", defaultFee: "5.00", overrides: [{ country: "FR", fee: "6.00" }]
        }, { DE: "5.00", FR: "6.00" })
      ]
    },
    { id: "atlantic", name: "远帆海外仓", overseas: true, commission: "12", templates: [], products: [] },
    {
      id: "domestic", name: "青禾本地店", overseas: false,
      products: [
        product("P-003", "商品丙 · 帆布手提袋", {
          countries: ["DE", "FR"], defaultFee: "5.00", overrides: [{ country: "DE", fee: "3.00" }]
        }, { DE: "3.00", FR: "5.00" })
      ]
    }
  ];

  function allocateTemplateId() {
    const ids = shops.flatMap(({ templates = [] }) => templates.map(({ id }) => id));
    return Math.max(100000, ...ids) + 1;
  }

  return {
    countries, attributes, shops, templateLimit, parseTemplateId, allocateTemplateId,
    decimal, money, validCommission, validateRules, quote
  };
})();
