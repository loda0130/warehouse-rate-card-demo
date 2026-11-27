"use strict";

(() => {
  const {
    countries, attributes, shops, templateLimit, parseTemplateId, allocateTemplateId,
    decimal, money, validCommission, validateRules, quote
  } = rateCard;
  const byId = (id) => document.getElementById(id);
  const value = (id) => byId(id).value;
  const countryOptions = Object.entries(countries);
  const attributeOptions = attributes.map((attribute) => [attribute, attribute]);
  const productDialog = byId("product-dialog");
  const rateDialog = byId("rate-dialog");
  const trialDialog = byId("trial-dialog");
  const bulkDialog = byId("bulk-binding-dialog");
  const overrideDialog = byId("override-dialog");
  const commissionDialog = byId("commission-dialog");
  const productForm = byId("product-form");
  const shopPicker = byId("shop");
  const selectedProductIds = new Set();
  let shop = shops[0];
  let nextProductId = 4;
  let editingTemplate;
  let rateEditorVersion = 0;
  let productSession;
  let editingOverride;
  let bulkSession;

  function element(tag, content = "", className = "") {
    const node = document.createElement(tag);
    node.textContent = content;
    node.className = className;
    return node;
  }

  function button(label, className, action) {
    const control = element("button", label, "button " + className);
    control.type = "button";
    control.addEventListener("click", action);
    return control;
  }

  function options(select, entries, selected = "", placeholder = "") {
    select.replaceChildren();
    if (placeholder) select.add(new Option(placeholder, ""));
    for (const [id, name] of entries) select.add(new Option(name, id));
    select.value = selected;
  }

  function row(body, cells) {
    const tr = body.insertRow();
    for (const content of cells) tr.insertCell().append(content);
    return tr;
  }

  function emptyRow(body, columns, message) {
    const cell = row(body, [message]).cells[0];
    cell.colSpan = columns;
    cell.className = "empty-state";
  }

  function actions(...buttons) {
    const group = element("div", "", "actions");
    group.append(...buttons);
    return group;
  }

  function badge(text, active) {
    return element("span", text, active ? "badge badge-active" : "badge badge-inactive");
  }

  function announce(message) {
    byId("feedback").textContent = message;
  }

  function navigate(section) {
    if (location.hash === "#" + section) renderPage(true);
    else location.hash = section;
  }

  function renderPage(focus = false) {
    const rates = location.hash === "#rate-cards" && shop.overseas;
    byId("products").hidden = rates;
    byId("rate-cards").hidden = !rates;
    byId("rates-nav").hidden = !shop.overseas;
    byId(rates ? "products-nav" : "rates-nav").removeAttribute("aria-current");
    byId(rates ? "rates-nav" : "products-nav").setAttribute("aria-current", "page");
    const title = byId(rates ? "rates-title" : "products-title");
    byId("shop-name").textContent = shop.name;
    byId("location").textContent = title.textContent;
    announce("");
    if (rates) renderRates();
    else renderProducts();
    if (focus) title.focus();
  }

  function renderProducts() {
    const body = byId("product-rows");
    body.replaceChildren();
    byId("product-count").textContent = shop.products.length + " 件商品";
    byId("product-bulk-actions").hidden = !shop.overseas;
    byId("product-select-column").hidden = !shop.overseas;
    if (!shop.products.length) emptyRow(body, shop.overseas ? 5 : 4, "暂无商品，可新增商品开始演示。");
    for (const product of shop.products) {
      const name = element("div");
      name.append(element("span", product.name, "record-name"), element("span", product.id, "record-id"));
      const template = shop.templates?.find(({ id }) => id === product.shipping.templateId);
      const mode = element("div", template ? "物流价卡模板" : "单独指定");
      if (template) mode.append(element("span", templateLabel(template), "record-id"));
      const edit = button("编辑", "button-edit", () => openProduct("edit", product));
      const adjust = button("单独调价", "button-text", () => openProduct("adjust", product));
      const tr = row(body, [name, badge(product.listed ? "上架" : "下架", product.listed), mode, actions(edit, adjust)]);
      tr.dataset.product = product.id;
      tr.lastElementChild.className = "action-cell";
      if (shop.overseas) {
        const checkbox = element("input");
        checkbox.type = "checkbox";
        checkbox.dataset.selectProduct = product.id;
        checkbox.setAttribute("aria-label", `选择 ${product.name}（${product.id}）`);
        const cell = tr.insertCell(0);
        cell.className = "selection-cell";
        cell.append(checkbox);
      }
    }
    updateProductSelection();
  }

  function updateProductSelection() {
    const checkboxes = [...byId("product-rows").querySelectorAll("[data-select-product]")];
    for (const checkbox of checkboxes) checkbox.checked = selectedProductIds.has(checkbox.dataset.selectProduct);
    const selected = checkboxes.filter(({ checked }) => checked).length;
    const selectAll = byId("select-all-products");
    selectAll.disabled = !checkboxes.length;
    selectAll.checked = selected > 0 && selected === checkboxes.length;
    selectAll.indeterminate = selected > 0 && !selectAll.checked;
    byId("product-selection-count").textContent = `已选 ${selected} 件`;
    byId("bulk-change-template").disabled = !selected;
  }

  function templateLabel(template) {
    return template.name + (template.hidden ? "（已隐藏）" : "");
  }

  function renderRates() {
    byId("shop-commission").textContent = `店铺佣金率 ${shop.commission}%`;
    byId("rate-count").textContent = `已维护 ${shop.templates.length}/${templateLimit} 套模板`;
    byId("add-rate").disabled = shop.templates.length >= templateLimit;
    byId("resume-product").hidden = !(productSession?.suspended && productSession.shop === shop);
    const body = byId("rate-rows");
    body.replaceChildren();
    if (!shop.templates.length) emptyRow(body, 5, "暂无模板，可新增物流价卡模板。");
    for (const template of shop.templates) {
      const covered = [...new Set(template.rules.map((rule) => countries[rule.country]))].join("、");
      const edit = button("编辑", "button-edit", () => openRate(template));
      const visibility = button(template.hidden ? "取消隐藏" : "隐藏", "button-text", () => {
        template.hidden = !template.hidden;
        renderRates();
        focusRate(template, 1);
        announce(template.hidden ? `已隐藏「${template.name}」。` : `「${template.name}」已恢复可选。`);
      });
      const tr = row(body, [
        element("span", template.name, "record-name"), element("span", template.id, "template-code"), covered,
        badge(template.hidden ? "已隐藏" : "可选", !template.hidden), actions(edit, visibility)
      ]);
      tr.dataset.template = template.id;
      tr.lastElementChild.className = "action-cell";
    }
  }

  function focusRate(template, index = 0) {
    byId("rate-rows").querySelector(`[data-template="${template.id}"]`).querySelectorAll("button")[index].focus();
  }

  function openBulkBinding(fromFile) {
    const templates = shop.templates.filter(({ hidden }) => !hidden);
    bulkSession = {
      shop, fromFile, loading: false,
      entries: fromFile ? [] : shop.products.filter(({ id }) => selectedProductIds.has(id)).map(({ id }) => ({ productId: id }))
    };
    byId("bulk-binding-title").textContent = fromFile ? "表格导入换绑" : "批量修改物流模板";
    byId("bulk-selection-field").hidden = fromFile;
    byId("bulk-file-field").hidden = !fromFile;
    byId("bulk-template-hint").hidden = templates.length > 0;
    byId("bulk-file-status").textContent = "";
    byId("bulk-import-error").textContent = "";
    byId("binding-file").value = "";
    byId("choose-binding-file").disabled = false;
    options(byId("bulk-target-template"), templates.map(({ id, name }) => [id, `${name}（${id}）`]), "", "请选择模板");
    byId("bulk-target-template").disabled = !templates.length;
    renderBulkPreview();
    bulkDialog.showModal();
    byId(fromFile ? "choose-binding-file" : "bulk-target-template").focus();
  }

  function planBulkBindings() {
    const { shop: currentShop, entries, fromFile } = bulkSession;
    const products = new Map(currentShop.products.map((product) => [product.id, product]));
    const templates = new Map(currentShop.templates.map((template) => [template.id, template]));
    const commonTemplate = parseTemplateId(value("bulk-target-template"));
    return entries.map((entry) => {
      const templateId = fromFile ? entry.templateId : commonTemplate;
      const product = products.get(entry.productId);
      const template = templates.get(templateId);
      const previous = product?.shipping;
      const savedWeight = (decimal(previous?.weight)?.units ?? 0n) > 0n ? previous.weight : "";
      const attribute = previous?.attribute ?? "普货";
      const weight = savedWeight || entry.weight?.trim() || "";
      const plan = { entry, product, template, templateId, savedWeight, attribute, weight };
      if (!product) return { ...plan, error: "当前店铺找不到该商品ID。" };
      if (!templateId) return { ...plan, error: "请选择目标物流模板。" };
      if (!template) return { ...plan, error: "当前店铺找不到该物流模板ID。" };
      if (template.hidden) return { ...plan, error: "目标模板已隐藏。" };
      if (previous.mode === "template" && previous.templateId === templateId) return { ...plan, unchanged: true };

      const shipping = { mode: "template", templateId, attribute, weight, countries: previous.countries };
      const result = quote(template, shipping, currentShop.commission);
      if (result.prompt) return { ...plan, error: result.prompt };
      const missing = result.rows.filter(({ error }) => error);
      if (missing.length) {
        return {
          ...plan, error: missing.map(({ country, error }) =>
            error.startsWith(countries[country]) ? error : `${countries[country]} ${error}`
          ).join("。")
        };
      }
      return {
        ...plan,
        preview: result.rows.map(({ country, amount }) => `${countries[country]} €${amount}`).join("、"),
        updatedProduct: { ...product, shipping, amounts: Object.fromEntries(result.rows.map(({ country, amount }) => [country, amount])) }
      };
    });
  }

  function renderBulkPreview() {
    const body = byId("bulk-binding-rows");
    body.replaceChildren();
    const plans = planBulkBindings();
    if (!plans.length) emptyRow(body, 5, "选择表格后会显示换绑预览。");
    for (const { entry, product, template, templateId, savedWeight, attribute, weight, unchanged } of plans) {
      const productCell = element("div");
      productCell.append(element("span", product?.name ?? entry.productId, "record-name"));
      const origin = [product?.id, entry.sourceRow ? `表格第 ${entry.sourceRow} 行` : ""].filter(Boolean).join(" · ");
      if (origin) productCell.append(element("span", origin, "record-id"));
      const templateCell = element("div", template ? templateLabel(template) : templateId || "—");
      if (template) templateCell.append(element("span", template.id, "record-id template-code"));
      let weightCell = savedWeight || "—";
      if (product && !savedWeight && !unchanged) {
        const input = decimalInput(weight);
        input.placeholder = "补填重量";
        input.addEventListener("input", () => {
          entry.weight = input.value;
          updateBulkPreview();
        });
        weightCell = tableControl(input, `${entry.productId} 计费重量（kg）`);
      }
      const tr = row(body, [productCell, templateCell, product ? attribute : "—", weightCell, ""]);
      tr.cells[3].className = "numeric";
    }
    updateBulkPreview(plans);
  }

  function updateBulkPreview(plans = planBulkBindings()) {
    const rows = byId("bulk-binding-rows").rows;
    let rejected = 0;
    let unchanged = 0;
    for (const [index, plan] of plans.entries()) {
      if (plan.error) rejected++;
      if (plan.unchanged) unchanged++;
      const text = plan.error ?? (plan.unchanged ? "已绑定目标模板，保留已存运费。" : plan.preview);
      const style = plan.error ? "feedback feedback-error" : plan.unchanged ? "muted" : "feedback";
      rows[index].cells[4].replaceChildren(element("span", text, style));
    }
    const ready = plans.length - rejected - unchanged;
    byId("bulk-binding-summary").textContent = plans.length
      ? `共 ${plans.length} 件，可换绑 ${ready} 件，已绑定 ${unchanged} 件，待处理 ${rejected} 件` : "";
    byId("save-bulk-bindings").disabled = bulkSession.loading || !plans.length || rejected > 0;
  }

  async function importProductBindings(event) {
    const input = event.currentTarget;
    const [file] = input.files;
    input.value = "";
    if (!file || bulkSession.loading) return;
    const session = bulkSession;
    const isCurrent = () => bulkDialog.open && bulkSession === session;
    session.loading = true;
    session.entries = [];
    byId("choose-binding-file").disabled = true;
    byId("bulk-file-status").textContent = "正在读取表格…";
    byId("bulk-import-error").textContent = "";
    renderBulkPreview();
    try {
      const entries = await rateCardXlsx.readBindings(file);
      if (!isCurrent()) return;
      session.entries = entries;
      byId("bulk-file-status").textContent = file.name;
    } catch (error) {
      if (!isCurrent()) return;
      byId("bulk-file-status").textContent = "";
      byId("bulk-import-error").textContent = error.message;
    } finally {
      if (isCurrent()) {
        session.loading = false;
        byId("choose-binding-file").disabled = false;
        renderBulkPreview();
        byId("choose-binding-file").focus();
      }
    }
  }

  function saveBulkBindings(event) {
    event.preventDefault();
    if (bulkSession.loading || shop !== bulkSession.shop) return;
    const plans = planBulkBindings();
    updateBulkPreview(plans);
    if (byId("save-bulk-bindings").disabled) return;
    const updates = new Map(plans.filter(({ updatedProduct }) => updatedProduct).map(({ updatedProduct }) => [updatedProduct.id, updatedProduct]));
    shop.products = shop.products.map((product) => updates.get(product.id) ?? product);
    refreshSuspendedBinding(updates);
    selectedProductIds.clear();
    bulkDialog.close();
    renderProducts();
    byId(bulkSession.fromFile ? "import-product-bindings" : "add-product").focus();
    const unchanged = plans.length - updates.size;
    announce(`已换绑 ${updates.size} 件商品。${unchanged ? `另有 ${unchanged} 件已绑定目标模板。` : ""}`);
  }

  function refreshSuspendedBinding(updates) {
    if (!productSession?.suspended || productSession.shop !== shop) return;
    const updated = updates.get(productSession.original?.id);
    if (!updated) return;
    const shippingEdited = shippingChanged(readShipping()) || byId("apply-quote").checked;
    productSession.original = updated;
    if (shippingEdited) return;

    const { mode, templateId, attribute, weight } = updated.shipping;
    productForm.elements.shippingMode.value = mode;
    renderTemplateOptions(templateId);
    byId("product-attribute").value = attribute;
    byId("product-weight").value = weight;
  }

  const trialResultIds = ["trial-amount", "trial-breakdown", "trial-calculation"];

  function resetTrialResult() {
    byId("trial-error").textContent = "";
    byId("trial-prompt").textContent = shop.templates.length
      ? "选择试算条件后，点击「计算运费」。"
      : "当前店铺暂无价卡模板。新增模板后可进行试算。";
    byId("trial-prompt").hidden = false;
    for (const id of trialResultIds) byId(id).hidden = true;
  }

  function openTrial() {
    const templates = shop.templates.map((template) => [template.id, templateLabel(template)]);
    options(byId("trial-template"), templates, "", templates.length ? "请选择模板" : "暂无模板");
    options(byId("trial-country"), countryOptions, "", "请选择国家");
    options(byId("trial-attribute"), attributeOptions, "", "请选择物流属性");
    byId("trial-weight").value = "";
    byId("calculate-trial").disabled = !templates.length;
    resetTrialResult();
    trialDialog.showModal();
  }

  function calculateTrial(event) {
    event.preventDefault();
    if (!shop.templates.length) return;
    resetTrialResult();
    const templateId = parseTemplateId(value("trial-template"));
    const template = shop.templates.find(({ id }) => id === templateId);
    const country = value("trial-country");
    const attribute = value("trial-attribute");
    const weight = value("trial-weight").trim();
    const fail = (message, id) => {
      byId("trial-error").textContent = message;
      byId(id).focus();
    };
    if (!template) return fail("请选择价卡模板。", "trial-template");
    if (!country) return fail("请选择销售国家。", "trial-country");
    if (!attribute) return fail("请选择物流属性。", "trial-attribute");
    const shipping = { countries: [country], attribute, weight };
    const { prompt, rows: [result] } = quote(template, shipping, shop.commission, { includeFees: true });
    if (prompt) return fail(prompt, "trial-weight");
    if (result.error) {
      byId("trial-error").textContent = result.error;
      return;
    }

    const { item, perKg, operation, weightFee, subtotal, divisor } = result.fees;
    byId("trial-range").textContent = result.range + " kg";
    byId("trial-item").textContent = "€" + item + " / 件";
    byId("trial-per-kg").textContent = "€" + perKg + " / kg";
    byId("trial-weight-fee").textContent = "€" + weightFee;
    byId("trial-operation").textContent = "€" + operation + " / 件";
    byId("trial-subtotal").textContent = "€" + subtotal;
    byId("trial-commission").textContent = shop.commission + "%";
    byId("trial-calculation").textContent =
      `（${item} + ${weight} × ${perKg} + ${operation}）÷（1 − ${shop.commission}%）\n` +
      `= ${subtotal} ÷ ${divisor} ≈ €${result.amount}`;
    byId("trial-amount").textContent = "€" + result.amount;
    byId("trial-prompt").hidden = true;
    for (const id of trialResultIds) byId(id).hidden = false;
  }

  function tableControl(control, label, required = true) {
    const wrapper = element("div", "", "field");
    control.setAttribute("aria-label", label);
    control.required = required;
    wrapper.append(control);
    return wrapper;
  }

  function decimalInput(initial = "") {
    const input = element("input");
    input.inputMode = "decimal";
    input.value = initial;
    return input;
  }

  const ruleFields = [
    ["country", "销售国家", countryOptions], ["attribute", "物流属性", attributeOptions],
    ["lower", "重量下限（kg）"], ["upper", "重量上限（kg）"], ["item", "item 费（€/件）"],
    ["perKg", "每 kg 费用（€/kg）"], ["operation", "操作费（€/件）"]
  ];

  function appendRule(rule = { lower: "0" }) {
    const fields = ruleFields.map(([key, label, entries]) => {
      const control = entries ? element("select") : decimalInput(rule[key]);
      if (entries) options(control, entries, rule[key] ?? "", "请选择");
      control.name = key;
      return tableControl(control, label);
    });
    const remove = button("移除", "button-text", () => {
      const next = tr.nextElementSibling ?? tr.previousElementSibling;
      tr.remove();
      (next?.querySelector("button") ?? byId("add-rule")).focus();
      byId("rate-error").textContent = "";
    });
    const tr = row(byId("rule-rows"), [...fields, remove]);
    for (const cell of [...tr.cells].slice(2, 7)) cell.className = "numeric";
    tr.cells[7].className = "action-cell";
    return tr;
  }

  function openRate(template) {
    rateEditorVersion++;
    editingTemplate = template;
    byId("rate-title").textContent = template ? "编辑模板" : "新增模板";
    byId("rate-name").value = template?.name ?? "";
    byId("rate-error").textContent = "";
    byId("rate-import-status").textContent = "";
    byId("rate-import-error").textContent = "";
    byId("rate-file").value = "";
    setRateImportBusy(false);
    byId("rule-rows").replaceChildren();
    for (const rule of template?.rules ?? [undefined]) appendRule(rule);
    rateDialog.showModal();
    rateDialog.querySelector(".dialog-content").scrollTop = 0;
  }

  function readRateRows(entries = [...byId("rule-rows").rows]) {
    return entries.map((tr) => Object.fromEntries(
      [...tr.querySelectorAll("input, select")].map((input) => [input.name, input.value.trim()])
    ));
  }

  function setRateImportBusy(busy) {
    byId("import-rate").disabled = busy;
    byId("save-rate").disabled = busy;
  }

  async function importRateWorkbook(event) {
    const input = event.currentTarget;
    const [file] = input.files;
    input.value = "";
    if (!file) return;
    const version = rateEditorVersion;
    const isCurrent = () => rateDialog.open && rateEditorVersion === version;
    const status = byId("rate-import-status");
    const error = byId("rate-import-error");
    error.textContent = "";
    status.textContent = "正在读取 .xlsx 文件…";
    setRateImportBusy(true);
    try {
      const rules = await rateCardXlsx.readWorkbook(file);
      if (!isCurrent()) return;
      byId("rule-rows").replaceChildren();
      for (const rule of rules) appendRule(rule);
      byId("rate-error").textContent = "";
      status.textContent = `已用 ${rules.length} 条规则替换当前费率明细。保存模板后生效。`;
    } catch (problem) {
      if (!isCurrent()) return;
      status.textContent = "";
      error.textContent = problem.code === "INVALID_WORKBOOK"
        ? problem.message + "可点击上方「模板下载」重新填写。"
        : problem.message;
    } finally {
      if (isCurrent()) {
        setRateImportBusy(false);
        byId("import-rate").focus();
      }
    }
  }

  function downloadRateWorkbook(filename, rules) {
    const url = URL.createObjectURL(rateCardXlsx.makeWorkbook(rules));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function saveRate(event) {
    event.preventDefault();
    if (byId("save-rate").disabled) return;
    const name = value("rate-name").trim();
    const entries = [...byId("rule-rows").rows];
    const error = byId("rate-error");
    if (!name) {
      error.textContent = "请填写模板名称。";
      byId("rate-name").focus();
      return;
    }
    if (!entries.length) {
      error.textContent = "请至少添加一条费率规则。";
      byId("add-rule").focus();
      return;
    }
    const rules = readRateRows(entries);
    const problem = validateRules(rules);
    if (problem) {
      error.textContent = `第 ${problem.index + 1} 行有误。${problem.message}`;
      entries[problem.index].querySelector("select").focus();
      error.scrollIntoView({ block: "nearest" });
      return;
    }
    const template = editingTemplate ?? { id: allocateTemplateId(), hidden: false };
    Object.assign(template, { name, rules });
    if (!editingTemplate) shop.templates.push(template);
    rateDialog.close();
    renderRates();
    focusRate(template);
    announce(`已保存模板「${name}」。`);
  }

  const skuFields = [["price", "售价"], ["stock", "库存"], ["weight", "SKU 重量"]];

  function renderSkus(skus) {
    const body = byId("sku-rows");
    body.replaceChildren();
    for (const sku of skus) {
      const inputs = skuFields.map(([key, label]) => {
        const input = decimalInput(sku[key]);
        input.name = key;
        if (key === "stock") input.inputMode = "numeric";
        return tableControl(input, `${sku.code} ${label}`);
      });
      const tr = row(body, [sku.code, sku.variant, ...inputs]);
      for (const cell of [...tr.cells].slice(2)) cell.className = "numeric";
    }
  }

  function renderCountries(selected) {
    byId("product-countries").replaceChildren(...countryOptions.map(([code, name]) => {
      const label = element("label");
      const input = element("input");
      input.type = "checkbox";
      input.name = "country";
      input.value = code;
      input.checked = selected.includes(code);
      label.append(input, name);
      return label;
    }));
  }

  function renderTemplateOptions(selected) {
    const select = byId("product-template");
    const available = shop.templates?.filter((template) => !template.hidden) ?? [];
    const original = shop.templates?.find(({ id }) => id === productSession.original?.shipping.templateId);
    options(select, available.map(({ id, name }) => [id, name]), "", "请选择模板");
    if (original?.hidden) {
      const existing = new Option(templateLabel(original), original.id);
      existing.disabled = true;
      select.add(existing, 1);
    }
    const optionValue = String(selected);
    select.value = [...select.options].some(({ value }) => value === optionValue) ? optionValue : "";
    byId("manage-rates").hidden = available.length > 0;
  }

  function openProduct(context, original) {
    const adjusting = context === "adjust";
    const shipping = original?.shipping;
    const skus = original?.skus ?? [
      { code: "SKU-001", variant: "红色", price: "5.00", stock: "100", weight: "0.30" },
      { code: "SKU-002", variant: "蓝色", price: "5.00", stock: "100", weight: "0.35" }
    ];
    productSession = { context, shop, original, skus, overrides: structuredClone(shipping?.overrides ?? []) };
    byId("product-title").textContent = { add: "新增商品", edit: "编辑商品", adjust: "调整价格重量库存" }[context];
    byId("save-product").textContent = adjusting ? "确定" : "保存商品";
    byId("product-name-field").hidden = adjusting;
    byId("adjust-fields").hidden = !adjusting;
    byId("product-name").value = original?.name ?? "";
    byId("adjust-product-name").textContent = original?.name ?? "";
    byId("adjust-reason").value = "";
    productForm.elements.listing.value = original?.listed === false ? "unlisted" : "listed";
    renderSkus(skus);

    byId("shipping-mode").hidden = !shop.overseas;
    productForm.elements.shippingMode.value = shipping?.mode ?? "manual";
    renderCountries(shipping?.countries ?? ["DE", "FR"]);
    byId("default-fee").value = shipping?.defaultFee ?? "5.00";
    renderOverrides();
    renderTemplateOptions(shipping?.templateId ?? "");
    options(byId("product-attribute"), attributeOptions, shipping?.attribute ?? "普货");
    byId("product-weight").value = shipping?.weight ?? "";
    byId("apply-quote").checked = false;
    byId("product-error").textContent = "";
    updateShipping();
    productDialog.showModal();
    byId(adjusting ? "adjust-reason" : "product-name").focus({ preventScroll: true });
    productDialog.querySelector(".dialog-content").scrollTop = 0;
  }

  function readShipping() {
    const selected = [...byId("product-countries").querySelectorAll("input:checked")].map(({ value }) => value);
    if (shop.overseas && productForm.elements.shippingMode.value === "template") {
      return { mode: "template", countries: selected, attribute: value("product-attribute"),
        templateId: parseTemplateId(value("product-template")), weight: value("product-weight").trim() };
    }
    return { mode: "manual", countries: selected, attribute: productSession.original?.shipping.attribute ?? "普货",
      defaultFee: value("default-fee").trim(), overrides: productSession.overrides };
  }

  function shippingChanged(shipping) {
    const saved = productSession.original?.shipping;
    if (!saved || shipping.mode !== (saved.mode ?? "manual")) return true;
    if (JSON.stringify(shipping.countries) !== JSON.stringify(saved.countries)) return true;
    if (shipping.mode === "template") {
      return ["templateId", "attribute", "weight"].some((key) => shipping[key] !== saved[key]);
    }
    return shipping.defaultFee !== saved.defaultFee || JSON.stringify(shipping.overrides) !== JSON.stringify(saved.overrides ?? []);
  }

  function calculate(shipping) {
    if (shipping.mode === "template") {
      const template = shop.templates.find(({ id }) => id === shipping.templateId);
      if (!template && shop.templates.every(({ hidden }) => hidden)) {
        return { prompt: "暂无可选模板。可前往价卡管理，或选择单独指定运费。", rows: [] };
      }
      return quote(template, shipping, shop.commission);
    }
    if (!shipping.countries.length) return { prompt: "请至少选择一个可售国家。", rows: [] };
    if (!decimal(shipping.defaultFee)) return { prompt: "请输入非负的默认运费。", rows: [] };
    return { prompt: "", rows: shipping.countries.map((country) => {
      const override = shipping.overrides.find((entry) => entry.country === country);
      return { country, amount: money(override?.fee ?? shipping.defaultFee) };
    }) };
  }

  function updateShipping() {
    const shipping = readShipping();
    const templateMode = shipping.mode === "template";
    const adjusting = productSession.context === "adjust";
    const changed = shippingChanged(shipping);
    byId("manual-fields").hidden = templateMode;
    byId("template-fields").hidden = !templateMode;
    byId("shipping-results").hidden = !templateMode && !adjusting;
    if (!templateMode && !adjusting) return;

    byId("product-commission").textContent = `店铺佣金率 ${shop.commission}%`;
    byId("quote-title").textContent = adjusting ? "国家运费对比" : "按国家计算运费";
    byId("current-amount-heading").hidden = !adjusting;
    byId("range-heading").hidden = !templateMode;
    const result = calculate(shipping);
    const body = byId("quote-rows");
    body.replaceChildren();
    byId("quote-prompt").textContent = result.prompt;
    const saved = productSession.original?.amounts ?? {};
    if (!result.rows.length) {
      const columns = 2 + Number(adjusting) + Number(templateMode);
      if (adjusting) {
        for (const [country, amount] of Object.entries(saved)) {
          renderQuoteRow(body, { country }, adjusting, templateMode, amount);
        }
      }
      if (!body.rows.length) emptyRow(body, columns, "补全运费配置后显示试算结果。");
    }
    for (const resultRow of result.rows) renderQuoteRow(body, resultRow, adjusting, templateMode, saved[resultRow.country]);

    const canRequote = templateMode && !changed && !!productSession.original;
    byId("apply-quote-field").hidden = !canRequote;
    byId("quote-save-hint").textContent = canRequote && !byId("apply-quote").checked
      ? "保存商品其他字段时保留当前运费。勾选后可应用试算结果。"
      : "";
  }

  function renderQuoteRow(body, result, adjusting, templateMode, current) {
    const cells = [countries[result.country]];
    if (adjusting) cells.push(current ?? "—");
    cells.push(result.amount ?? "—");
    if (templateMode) cells.push(result.error ? element("span", result.error, "feedback feedback-error") : result.range ?? "—");
    const tr = row(body, cells);
    tr.cells[1].className = "numeric";
    if (adjusting) tr.cells[2].className = "numeric";
  }

  function renderOverrides() {
    const body = byId("override-rows");
    body.replaceChildren();
    if (!productSession.overrides.length) emptyRow(body, 3, "暂无国家运费，使用默认运费。");
    for (const override of productSession.overrides) {
      const edit = button("修改", "button-edit", () => openOverride(override));
      const remove = button("移除", "button-text", () => {
        productSession.overrides = productSession.overrides.filter((entry) => entry !== override);
        renderOverrides();
        updateShipping();
        byId("add-override").focus();
      });
      const tr = row(body, [countries[override.country], money(override.fee), actions(edit, remove)]);
      tr.dataset.country = override.country;
      tr.cells[1].className = "numeric";
      tr.cells[2].className = "action-cell";
    }
    byId("add-override").disabled = productSession.overrides.length >= countryOptions.length;
  }

  function openOverride(override) {
    editingOverride = override;
    byId("override-title").textContent = override ? "修改国家运费" : "新增国家运费";
    const available = countryOptions.filter(([code]) => !productSession.overrides.some(
      (entry) => entry !== override && entry.country === code
    ));
    options(byId("override-country"), available, override?.country ?? "", "请选择");
    byId("override-fee").value = override?.fee ?? "";
    byId("override-error").textContent = "";
    overrideDialog.showModal();
  }

  function saveOverride(event) {
    event.preventDefault();
    const country = value("override-country");
    const fee = value("override-fee").trim();
    if (!country || !decimal(fee)) {
      byId("override-error").textContent = country ? "请输入非负的国家运费。" : "请选择国家或地区。";
      byId(country ? "override-fee" : "override-country").focus();
      return;
    }
    const entry = { country, fee };
    if (editingOverride) {
      const index = productSession.overrides.indexOf(editingOverride);
      productSession.overrides[index] = entry;
    } else {
      productSession.overrides.push(entry);
    }
    overrideDialog.close();
    renderOverrides();
    updateShipping();
    byId("override-rows").querySelector(`[data-country="${country}"] button`).focus();
  }

  function saveProduct(event) {
    event.preventDefault();
    const { context, original, skus } = productSession;
    const adjusting = context === "adjust";
    const name = adjusting ? original.name : value("product-name").trim();
    const error = byId("product-error");
    const fail = (message, focus = error) => {
      error.textContent = message;
      focus.focus();
    };
    if (!name) return fail("请填写商品名称。", byId("product-name"));

    const updatedSkus = [...byId("sku-rows").rows].map((tr, index) => ({
      ...skus[index],
      ...Object.fromEntries([...tr.querySelectorAll("input")].map((input) => [input.name, input.value.trim()]))
    }));
    const invalidSku = updatedSkus.findIndex(({ price, stock, weight }) => !decimal(price) || !/^\d+$/.test(stock) || !decimal(weight));
    if (invalidSku !== -1) {
      return fail(`${updatedSkus[invalidSku].code} 的售价和 SKU 重量须为非负数，库存须为非负整数。`);
    }

    const shipping = readShipping();
    const updateAmounts = shippingChanged(shipping) || (shipping.mode === "template" && byId("apply-quote").checked);
    let amounts = original?.amounts;
    if (updateAmounts) {
      const result = calculate(shipping);
      if (result.prompt) return fail(result.prompt, shipping.mode === "manual" && shipping.countries.length ? byId("default-fee") : error);
      if (result.rows.some(({ error }) => error)) {
        const missing = result.rows.filter(({ error }) => error).map(({ country }) => countries[country]);
        return fail(`${missing.join("、")}缺少报价。请检查试算结果后再提交。`);
      }
      amounts = Object.fromEntries(result.rows.map(({ country, amount }) => [country, amount]));
    }

    const product = {
      ...original,
      id: original?.id ?? "P-" + String(nextProductId++).padStart(3, "0"),
      name, skus: updatedSkus,
      listed: adjusting ? productForm.elements.listing.value === "listed" : original?.listed ?? true,
      shipping: updateAmounts ? shipping : original.shipping,
      amounts
    };
    if (adjusting) product.lastAdjustmentReason = value("adjust-reason").trim();
    if (original) shop.products[shop.products.indexOf(original)] = product;
    else shop.products.push(product);
    productDialog.close();
    renderProducts();
    const controls = byId("product-rows").querySelector(`[data-product="${product.id}"]`).querySelectorAll("button");
    (original ? controls[adjusting ? 1 : 0] : byId("add-product")).focus();
    announce(adjusting ? `已提交「${name}」的调价申请。` : `已保存商品「${name}」。`);
  }

  options(shopPicker, shops.map(({ id, name, overseas }) => [id, name + (overseas ? "" : "（非海外仓）")]), shop.id);
  shopPicker.addEventListener("change", () => {
    shop = shops.find(({ id }) => id === shopPicker.value);
    selectedProductIds.clear();
    if (!shop.overseas && location.hash === "#rate-cards") history.replaceState(null, "", "#products");
    renderPage();
  });
  window.addEventListener("hashchange", () => {
    if (productDialog.open && location.hash !== "#products") history.replaceState(null, "", "#products");
    renderPage(true);
    if (productSession?.resume && location.hash === "#products") {
      productSession.resume = false;
      productDialog.showModal();
      byId("product-template").focus();
    }
  });
  for (const control of document.querySelectorAll("[data-close]")) {
    control.addEventListener("click", () => control.closest("dialog").close());
  }
  byId("open-trial").addEventListener("click", openTrial);
  byId("trial-form").addEventListener("submit", calculateTrial);
  byId("trial-form").addEventListener("input", resetTrialResult);
  byId("product-rows").addEventListener("change", (event) => {
    const id = event.target.dataset.selectProduct;
    if (!id) return;
    if (event.target.checked) selectedProductIds.add(id);
    else selectedProductIds.delete(id);
    updateProductSelection();
  });
  byId("select-all-products").addEventListener("change", (event) => {
    selectedProductIds.clear();
    if (event.target.checked) {
      for (const { id } of shop.products) selectedProductIds.add(id);
    }
    updateProductSelection();
  });
  byId("bulk-change-template").addEventListener("click", () => openBulkBinding(false));
  byId("import-product-bindings").addEventListener("click", () => openBulkBinding(true));
  byId("bulk-target-template").addEventListener("change", renderBulkPreview);
  byId("choose-binding-file").addEventListener("click", () => byId("binding-file").click());
  byId("binding-file").addEventListener("change", importProductBindings);
  byId("bulk-binding-form").addEventListener("submit", saveBulkBindings);
  byId("add-rate").addEventListener("click", () => openRate());
  byId("add-rule").addEventListener("click", () => appendRule().querySelector("select").focus());
  byId("import-rate").addEventListener("click", () => byId("rate-file").click());
  byId("rate-file").addEventListener("change", importRateWorkbook);
  byId("download-rate-template").addEventListener("click", () => downloadRateWorkbook("物流价卡导入模板.xlsx"));
  byId("export-rate").addEventListener("click", () => {
    const name = (value("rate-name").trim() || "物流价卡").replace(/[<>:"/\\|?*]/g, "_");
    downloadRateWorkbook(`${name}-费率明细.xlsx`, readRateRows());
  });
  byId("rate-form").addEventListener("submit", saveRate);
  byId("rate-form").addEventListener("input", () => { byId("rate-error").textContent = ""; });
  byId("edit-commission").addEventListener("click", () => {
    byId("commission-input").value = shop.commission;
    byId("commission-error").textContent = "";
    commissionDialog.showModal();
  });
  byId("commission-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const entered = value("commission-input").trim();
    if (!validCommission(entered)) {
      byId("commission-error").textContent = "佣金率须大于或等于 0%，且小于 100%。";
      byId("commission-input").focus();
      return;
    }
    shop.commission = entered;
    commissionDialog.close();
    renderRates();
    announce("已保存店铺佣金率。");
  });
  byId("add-product").addEventListener("click", () => openProduct("add"));
  productForm.addEventListener("input", (event) => {
    byId("product-error").textContent = "";
    if (event.target.closest(".shipping-section")) updateShipping();
  });
  productForm.addEventListener("submit", saveProduct);
  byId("add-override").addEventListener("click", () => openOverride());
  byId("override-form").addEventListener("submit", saveOverride);
  byId("manage-rates").addEventListener("click", () => {
    productSession.suspended = true;
    productDialog.close();
    navigate("rate-cards");
  });
  byId("resume-product").addEventListener("click", () => {
    const selected = value("product-template");
    productSession.suspended = false;
    productSession.resume = true;
    renderTemplateOptions(selected);
    updateShipping();
    navigate("products");
  });

  renderPage();
})();
