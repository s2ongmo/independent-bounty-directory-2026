"use strict";

const fieldIds = ["search", "category", "currency", "order"];
const fields = Object.fromEntries(fieldIds.map(id => [id, document.getElementById(id)]));
const programsBody = document.getElementById("programs");
const resultCount = document.getElementById("result-count");
const emptyMessage = document.getElementById("empty");
const exportButton = document.getElementById("export");
const template = document.getElementById("program-row");
const collator = new Intl.Collator(["ko", "en"], {numeric: true, sensitivity: "base"});
const numbers = new Intl.NumberFormat("ko-KR");
let programs = [];
let visible = [];

document.querySelector(".filter-form").addEventListener("submit", event => event.preventDefault());
fields.search.addEventListener("input", render);
for (const field of [fields.category, fields.currency, fields.order]) {
  field.addEventListener("change", render);
}
exportButton.addEventListener("click", exportCsv);

function appendOption(select, value) {
  select.add(new Option(value, value));
}

function externalLink(text, href) {
  const link = document.createElement("a");
  link.textContent = text;
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function fold(value) {
  return String(value).normalize("NFKC").toLocaleLowerCase();
}

function compare(a, b) {
  const names = collator.compare(a.name, b.name);
  if (fields.order.value === "reward") {
    const currencies = collator.compare(a.currency || "\uffff", b.currency || "\uffff");
    return currencies || (b.maximum ?? -1) - (a.maximum ?? -1) || names;
  }
  return names;
}

function renderRow(record) {
  const row = template.content.cloneNode(true);
  const name = row.querySelector(".program-name");
  name.textContent = record.name;
  name.href = record.policy;
  const organization = record.operator !== record.name ? " · " + record.operator : "";
  row.querySelector(".program-category").textContent = record.category + organization;
  row.querySelector(".reward").textContent = record.reward;
  row.querySelector(".reporting").textContent = record.reporting;
  row.querySelector(".payment").textContent = record.payment;
  row.querySelector(".evidence-note").textContent = record.note;
  row.querySelector(".payout-quote").textContent = record.payoutEvidence.quote;
  row.querySelector(".payout-policy").href = record.payoutEvidence.url;
  row.querySelector(".payout-quote").cite = record.payoutEvidence.url;
  const links = row.querySelector(".links");
  links.append(externalLink("공식 정책 ↗", record.policy));
  record.sources.forEach((source, index) => {
    const text = record.sources.length === 1 ? "관련 문서 ↗" : "관련 문서 " + (index + 1) + " ↗";
    links.append(externalLink(text, source));
  });
  return row;
}

function render() {
  const terms = fold(fields.search.value).trim().split(/\s+/).filter(Boolean);
  visible = programs.filter(record =>
    (!fields.category.value || record.category === fields.category.value) &&
    (!fields.currency.value || record.currency === fields.currency.value) &&
    terms.every(term => record.searchText.includes(term))
  ).sort(compare);
  const rows = document.createDocumentFragment();
  for (const record of visible) {
    rows.append(renderRow(record));
  }
  programsBody.replaceChildren(rows);
  resultCount.textContent = numbers.format(visible.length) + "개 표시 · 전체 " + numbers.format(programs.length) + "개";
  exportButton.disabled = visible.length === 0;
  emptyMessage.hidden = visible.length > 0;
}

function csvCell(value) {
  const original = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(original) ? "'" + original : original;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function exportCsv() {
  const headings = ["프로그램", "운영사", "분야", "통화", "공개 보상", "접수 방식", "지급 수단", "공식 정책", "지급 근거 원문", "공식 지급 조항", "확인 내용", "관련 문서", "조사·편집"];
  const rows = visible.map(record => [
    record.name, record.operator, record.category, record.currency, record.reward,
    record.reporting, record.payment, record.policy, record.payoutEvidence.quote, record.payoutEvidence.url,
    record.note, record.sources.join(" | "), "Team N1TRO",
  ]);
  const data = [headings, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob(["\ufeff", data, "\r\n"], {type: "text/csv;charset=utf-8"});
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "team-n1tro-bug-bounty-directory.csv";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function populate(data) {
  programs = data.programs.map(record => ({
    ...record,
    searchText: fold([record.name, record.operator, record.aliases, record.category, record.policy, record.reporting, record.payment].join(" ")),
  }));
  document.getElementById("total").textContent = numbers.format(programs.length) + "개";
  const checked = new Date(data.updated + "T00:00:00Z");
  const dateLabel = document.getElementById("checked-date");
  dateLabel.dateTime = data.updated;
  dateLabel.textContent = new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(checked) + " 확인";

  for (const tag of [...new Set(programs.map(record => record.category))].sort(collator.compare)) {
    appendOption(fields.category, tag);
  }
  for (const currency of [...new Set(programs.map(record => record.currency).filter(Boolean))].sort()) {
    appendOption(fields.currency, currency);
  }
  const sources = document.getElementById("sources");
  for (const source of data.sources) {
    const item = document.createElement("li");
    item.append(externalLink(source.name + " ↗", source.url));
    sources.append(item);
  }
  render();
}

async function load() {
  try {
    const response = await fetch("./programs.json");
    if (!response.ok) {
      throw new Error("Directory data response: " + response.status);
    }
    populate(await response.json());
  } catch (error) {
    resultCount.textContent = "목록을 불러오지 못했습니다. 위의 JSON 링크에서 데이터를 확인할 수 있습니다.";
    console.error(error);
  }
}

void load();
