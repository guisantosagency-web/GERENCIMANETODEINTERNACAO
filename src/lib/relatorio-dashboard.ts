import { normalizarMunicipio } from "@/lib/municipio"
import { differenceInCalendarDays, differenceInMinutes, format, parseISO } from "date-fns"
import { lerTudo } from "@/lib/paginar"
import { ehPacienteTeste } from "@/lib/paciente-teste"
import { doModulo } from "@/lib/modulo-consulta"
import { ehPrioridade } from "@/lib/consultorio"
import { agrupamento, dentroDoPeriodo, listarDias, paraIsoData, type Periodo } from "@/lib/periodo"

export type ModuloRelatorio = "internacoes" | "consulta" | "retorno" | "exames" | "entrega" | "triagem" | "admin"
export type SecaoRelatorio = {
  id: ModuloRelatorio
  titulo: string
  cor: string
  kpis: { r: string; v: string | number; d?: string }[]
  serie?: { titulo: string; pontos: [string, number][] }
  donut?: { titulo: string; fatias: { r: string; v: number; cor: string }[] }
  tabelas: { titulo: string; coluna: string; linhas: [string, number][] }[]
}

const top = (m: Record<string, number>, n = 10): [string, number][] => Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n)
const conta = <T,>(l: T[], f: (x: T) => string) => { const m: Record<string, number> = {}; l.forEach(x => { const k = f(x) || "NÃO INFORMADO"; m[k] = (m[k] || 0) + 1 }); return m }
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : "0%")
const normNome = (n?: string | null) => (n || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase()

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"]
/** Evolução no tempo: por hora (1 dia), por dia (até ~2 meses) ou por mês. */
function serieTemporal(itens: { data: string; hora?: string }[], periodo: Periodo, nome: string) {
  const modo = agrupamento(periodo)
  const m: Record<string, number> = {}
  itens.filter(i => i.data).forEach(i => {
    const k = modo === "hora" ? String(i.hora || "--").slice(0, 2) : modo === "dia" ? i.data.slice(0, 10) : i.data.slice(0, 7)
    m[k] = (m[k] || 0) + 1
  })
  let pontos: [string, number][]
  if (modo === "dia") pontos = listarDias(periodo).map(d => [d.slice(8, 10), m[d] || 0])
  else if (modo === "hora") pontos = Object.keys(m).sort().map(k => [`${k}h`, m[k]])
  else pontos = Object.keys(m).sort().map(k => [MESES[parseInt(k.slice(5, 7)) - 1] || k, m[k]])
  return { titulo: `${nome} ${modo === "hora" ? "por horário" : modo === "dia" ? "por dia" : "por mês"}`, pontos }
}
const fatias = (l: [string, number, string][]) => l.filter(x => x[1] > 0).map(([r, v, cor]) => ({ r, v, cor }))

type Ctx = { supabase: any; patients: any[]; doctors: any[]; periodo: Periodo }

async function internacoes({ patients, periodo }: Ctx): Promise<SecaoRelatorio> {
  const l = patients.filter(p => !ehPacienteTeste(p.paciente, p.cpf) && dentroDoPeriodo(paraIsoData(p.data), periodo))
  const uti = l.filter(p => (p.leito || "").toUpperCase().includes("UTI") || (p.destino || "").toUpperCase().includes("UTI")).length
  const criancas = l.filter(p => { const i = parseInt(String(p.idade).replace(/\D/g, "")) || 0; return i >= 0 && i <= 13 }).length
  const casa = l.filter(p => { const pr = (p.procedencia || "").toUpperCase(); return p.isResidencia === true || pr.includes("RESID") || pr === "CASA" || pr === "DOMICILIO" }).length
  return {
    id: "internacoes", titulo: "Internações", cor: "#6d28d9",
    serie: serieTemporal(l.map(p => ({ data: paraIsoData(p.data), hora: p.horario })), periodo, "Internações"),
    donut: { titulo: "Destino", fatias: fatias([["UTI", uti, "#dc2626"], ["Enfermaria", l.length - uti, "#6d28d9"]]) },
    kpis: [{ r: "Internações", v: l.length }, { r: "UTI", v: uti, d: pct(uti, l.length) }, { r: "Crianças (0–13)", v: criancas, d: pct(criancas, l.length) }, { r: "Vieram de casa", v: casa, d: pct(casa, l.length) }, { r: "Cidades de origem", v: new Set(l.map(p => (p.cidadeOrigem || "").toUpperCase())).size }],
    tabelas: [
      { titulo: "Cidades de origem", coluna: "Cidade", linhas: top(conta(l, p => (p.cidadeOrigem || "").trim().toUpperCase())) },
      { titulo: "Procedência", coluna: "Procedência", linhas: top(conta(l, p => (p.procedencia || "").trim().toUpperCase())) },
    ],
  }
}

async function consultas({ supabase, doctors, periodo }: Ctx, modulo: "Consulta" | "Retorno"): Promise<SecaoRelatorio> {
  const todas = await lerTudo(() => supabase.from("consultations").select("*").gte("date", periodo.inicio).lte("date", periodo.fim).order("id"))
  const l = todas.filter((c: any) => doModulo(c, modulo) && !ehPacienteTeste(c.patient_name, c.cpf))
  const atendidos = l.filter((c: any) => c.status === "Atendido" || c.status === "Finalizado").length
  const faltas = l.filter((c: any) => c.status === "Falta").length
  const esperas = l.map((c: any) => (c.arrival_time && c.called_at ? differenceInMinutes(new Date(c.called_at), new Date(c.arrival_time)) : null)).filter((n: any): n is number => n !== null && n >= 0 && n < 600)
  const nomeMed = (id: any) => doctors.find((d: any) => String(d.id) === String(id))?.name || "Sem médico"
  const rot = modulo === "Retorno" ? "Retornos" : "Consultas"
  return {
    id: modulo === "Retorno" ? "retorno" : "consulta", titulo: rot, cor: modulo === "Retorno" ? "#d97706" : "#ea580c",
    serie: serieTemporal(l.map((c: any) => ({ data: c.date, hora: c.time })), periodo, rot),
    donut: { titulo: "Situação", fatias: fatias([["Atendidos", atendidos, "#059669"], ["Faltas", faltas, "#e11d48"], ["Outros", l.length - atendidos - faltas, "#94a3b8"]]) },
    kpis: [{ r: rot, v: l.length }, { r: "Atendidos", v: atendidos }, { r: "Faltas", v: faltas }, { r: "Absenteísmo", v: pct(faltas, atendidos + faltas) }, { r: "Prioritários", v: l.filter((c: any) => ehPrioridade(c.priority)).length }, { r: "Espera média", v: esperas.length ? `${Math.round(esperas.reduce((a: number, b: number) => a + b, 0) / esperas.length)} min` : "--" }],
    tabelas: [
      { titulo: "Por médico", coluna: "Médico", linhas: top(conta(l, (c: any) => nomeMed(c.doctor_id))) },
      { titulo: "Por recepcionista", coluna: "Recepcionista", linhas: top(conta(l, (c: any) => String(c.receptionist_name || "Sistema").toUpperCase())) },
    ],
  }
}

async function exames({ supabase, periodo }: Ctx): Promise<SecaoRelatorio> {
  const todas = await lerTudo(() => supabase.from("exam_appointments").select("*").neq("status", "cancelado").gte("exam_date", periodo.inicio).lte("exam_date", periodo.fim).order("id"))
  const l = todas.filter((a: any) => !ehPacienteTeste(a.patient_name, a.cpf))
  const faltas = l.filter((a: any) => a.status === "falta").length
  const pres = l.filter((a: any) => ["presente", "realizando", "finalizado"].includes(a.status)).length
  return {
    id: "exames", titulo: "Exames", cor: "#4f46e5",
    serie: serieTemporal(l.map((a: any) => ({ data: a.exam_date, hora: a.exam_time })), periodo, "Exames"),
    donut: { titulo: "Comparecimento", fatias: fatias([["Presenças", pres, "#059669"], ["Faltas", faltas, "#e11d48"], ["Agendados", l.length - pres - faltas, "#94a3b8"]]) },
    kpis: [{ r: "Exames", v: l.length }, { r: "Pacientes", v: new Set(l.map((a: any) => a.cpf || a.sus || a.patient_name)).size }, { r: "Presenças", v: pres }, { r: "Faltas", v: faltas }, { r: "Absenteísmo", v: pct(faltas, pres + faltas) }],
    tabelas: [
      { titulo: "Procedimentos", coluna: "Procedimento", linhas: top(conta(l, (a: any) => (a.procedure_name || "").toUpperCase())) },
      { titulo: "Municípios", coluna: "Município", linhas: top(conta(l, (a: any) => normalizarMunicipio(a.municipio))) },
    ],
  }
}

async function entregas({ supabase, periodo }: Ctx): Promise<SecaoRelatorio> {
  const todas = await lerTudo(() => supabase.from("exam_appointments").select("*").neq("status", "cancelado").gte("exam_date", periodo.inicio).lte("exam_date", periodo.fim).order("id"))
  const l = todas.filter((a: any) => !ehPacienteTeste(a.patient_name, a.cpf))
  const ent = l.filter((a: any) => a.result_delivered)
  const pend = l.filter((a: any) => !a.result_delivered)
  const tempos = ent.map((a: any) => (a.result_delivered_at && a.exam_date ? differenceInCalendarDays(new Date(a.result_delivered_at), parseISO(a.exam_date)) : null)).filter((n: any): n is number => n !== null && n >= 0)
  const hoje = new Date()
  return {
    id: "entrega", titulo: "Entregas de exames", cor: "#0891b2",
    serie: serieTemporal(ent.filter((a: any) => a.result_delivered_at).map((a: any) => ({ data: String(a.result_delivered_at).slice(0, 10) })), periodo, "Entregas"),
    donut: (() => { const atr = pend.filter((a: any) => a.exam_date && differenceInCalendarDays(hoje, parseISO(a.exam_date)) >= 15).length; return { titulo: "Situação dos resultados", fatias: fatias([["Entregues", ent.length, "#059669"], ["Aguardando", pend.length - atr, "#f59e0b"], ["Atrasados", atr, "#e11d48"]]) } })(),
    kpis: [{ r: "Exames", v: l.length }, { r: "Entregues", v: ent.length, d: pct(ent.length, l.length) }, { r: "Aguardando", v: pend.length }, { r: "Atrasados (15+ dias)", v: pend.filter((a: any) => a.exam_date && differenceInCalendarDays(hoje, parseISO(a.exam_date)) >= 15).length }, { r: "Tempo até a entrega", v: tempos.length ? `${Math.round(tempos.reduce((a: number, b: number) => a + b, 0) / tempos.length)} dias` : "--" }],
    tabelas: [
      { titulo: "Quem entregou", coluna: "Atendente", linhas: top(conta(ent, (a: any) => !a.result_delivered_by || a.result_delivered_by === "LOGADO" ? "Não registrado" : String(a.result_delivered_by).toUpperCase())) },
      { titulo: "Aguardando entrega, por exame", coluna: "Exame", linhas: top(conta(pend, (a: any) => (a.procedure_name || "").toUpperCase())) },
    ],
  }
}

async function triagem({ supabase, periodo }: Ctx): Promise<SecaoRelatorio> {
  const [t, adm] = await Promise.all([
    lerTudo(() => supabase.from("surgery_triage").select("*").order("id")),
    lerTudo(() => supabase.from("nursing_admissions").select("*").order("id")),
  ])
  const dia = (x: any) => (x.created_at ? format(new Date(x.created_at), "yyyy-MM-dd") : "")
  const tl = t.filter((r: any) => !ehPacienteTeste(r.patient_name, r.cpf) && dentroDoPeriodo(dia(r), periodo))
  const al = adm.filter((r: any) => !ehPacienteTeste(r.patient_name, r.cpf) && dentroDoPeriodo(dia(r), periodo))
  const lanc = tl.filter((r: any) => r.is_launched).length
  const ex: Record<string, number> = {}
  tl.forEach((r: any) => { if (r.checklist_data) Object.entries(r.checklist_data).forEach(([k, v]: [string, any]) => { if (v && v.sim) ex[k] = (ex[k] || 0) + 1 }) })
  return {
    id: "triagem", titulo: "Triagem", cor: "#059669",
    serie: serieTemporal(tl.map((r: any) => ({ data: dia(r) })), periodo, "Triagens"),
    donut: { titulo: "Triagens cirúrgicas", fatias: fatias([["Lançadas", lanc, "#059669"], ["Pendentes", tl.length - lanc, "#f59e0b"]]) },
    kpis: [{ r: "Triagens cirúrgicas", v: tl.length }, { r: "Lançadas", v: lanc, d: pct(lanc, tl.length) }, { r: "Pendentes", v: tl.length - lanc }, { r: "Admissões de enfermagem", v: al.length }],
    tabelas: [{ titulo: "Exames mais solicitados na triagem", coluna: "Exame", linhas: top(ex).map(([k, v]) => [k.replace(/_/g, " ").toUpperCase(), v] as [string, number]) }],
  }
}

async function admin({ supabase, patients, periodo }: Ctx): Promise<SecaoRelatorio> {
  const l = patients.filter(p => !ehPacienteTeste(p.paciente, p.cpf) && dentroDoPeriodo(paraIsoData(p.data), periodo))
  const cons = (await lerTudo(() => supabase.from("consultations").select("id, patient_name, cpf, receptionist_name").gte("date", periodo.inicio).lte("date", periodo.fim).order("id"))).filter((c: any) => !ehPacienteTeste(c.patient_name, c.cpf))
  return {
    id: "admin", titulo: "Administração — produção por recepcionista", cor: "#475569",
    serie: serieTemporal(l.map(p => ({ data: paraIsoData(p.data), hora: p.horario })), periodo, "Internações"),
    donut: (() => {
      const r = top(conta(l, p => normNome(p.recepcionista)), 5); const resto = l.length - r.reduce((a, x) => a + x[1], 0)
      const cores = ["#475569", "#0b5d5b", "#6d28d9", "#d97706", "#0891b2"]
      return { titulo: "Internações por recepcionista", fatias: fatias([...r.map((x, i) => [x[0], x[1], cores[i]] as [string, number, string]), ["Outros", resto, "#cbd5e1"]]) }
    })(),
    kpis: [{ r: "Internações", v: l.length }, { r: "Consultas e retornos agendados", v: cons.length }],
    tabelas: [
      { titulo: "Internações por recepcionista", coluna: "Recepcionista", linhas: top(conta(l, p => normNome(p.recepcionista)), 15) },
      { titulo: "Consultas e retornos por recepcionista", coluna: "Recepcionista", linhas: top(conta(cons, (c: any) => normNome(c.receptionist_name) || "SISTEMA"), 15) },
    ],
  }
}

export async function coletarRelatorio(modulos: ModuloRelatorio[], ctx: Ctx): Promise<SecaoRelatorio[]> {
  const ordem: ModuloRelatorio[] = ["internacoes", "consulta", "retorno", "exames", "entrega", "triagem", "admin"]
  const out: SecaoRelatorio[] = []
  for (const m of ordem.filter(x => modulos.includes(x))) {
    if (m === "internacoes") out.push(await internacoes(ctx))
    else if (m === "consulta") out.push(await consultas(ctx, "Consulta"))
    else if (m === "retorno") out.push(await consultas(ctx, "Retorno"))
    else if (m === "exames") out.push(await exames(ctx))
    else if (m === "entrega") out.push(await entregas(ctx))
    else if (m === "triagem") out.push(await triagem(ctx))
    else out.push(await admin(ctx))
  }
  return out
}

const esc = (v: any) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

function svgBarras(pontos: [string, number][], cor: string) {
  const W = 560, H = 150, base = 128, topo = 14, esq = 26
  const max = Math.max(1, ...pontos.map(p => p[1]))
  if (pontos.length === 0 || pontos.every(p => p[1] === 0)) return `<div class="sem-dados">Sem registros no período</div>`
  const larg = (W - esq - 6) / pontos.length
  const passo = Math.ceil(pontos.length / 16)
  const mostrarValor = pontos.length <= 16
  const grade = [0, 0.5, 1].map(f => { const y = base - f * (base - topo); return `<line x1="${esq}" x2="${W}" y1="${y}" y2="${y}" stroke="#e2e8f0" stroke-width="0.6"/><text x="${esq - 4}" y="${y + 2.5}" text-anchor="end" font-size="7" fill="#94a3b8">${Math.round(max * f)}</text>` }).join("")
  const barras = pontos.map(([r, v], i) => {
    const h = (v / max) * (base - topo), x = esq + i * larg + larg * 0.16, w = larg * 0.68
    return `<rect x="${x.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(h, v ? 1 : 0).toFixed(1)}" rx="1.2" fill="${cor}"/>` +
      (mostrarValor && v ? `<text x="${(x + w / 2).toFixed(1)}" y="${(base - h - 2.5).toFixed(1)}" text-anchor="middle" font-size="7" font-weight="700" fill="#334155">${v}</text>` : "") +
      (i % passo === 0 ? `<text x="${(x + w / 2).toFixed(1)}" y="${base + 11}" text-anchor="middle" font-size="7" fill="#64748b">${esc(r)}</text>` : "")
  }).join("")
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" preserveAspectRatio="xMidYMid meet">${grade}<line x1="${esq}" x2="${W}" y1="${base}" y2="${base}" stroke="#94a3b8" stroke-width="0.8"/>${barras}</svg>`
}

function svgRosca(fatias: { r: string; v: number; cor: string }[]) {
  const total = fatias.reduce((a, f) => a + f.v, 0)
  if (!total) return `<div class="sem-dados">Sem registros no período</div>`
  const R = 38, C = 2 * Math.PI * R
  let acum = 0
  const arcos = fatias.map(f => { const len = (f.v / total) * C; const el = `<circle cx="50" cy="50" r="${R}" fill="none" stroke="${f.cor}" stroke-width="15" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-acum).toFixed(2)}" transform="rotate(-90 50 50)"/>`; acum += len; return el }).join("")
  const legenda = fatias.map(f => `<li><i style="background:${f.cor}"></i><span>${esc(f.r)}</span><b>${f.v.toLocaleString("pt-BR")}</b><em>${((f.v / total) * 100).toFixed(0)}%</em></li>`).join("")
  return `<div class="rosca"><svg viewBox="0 0 100 100" width="34mm" height="34mm">${arcos}<text x="50" y="49" text-anchor="middle" font-size="15" font-weight="700" fill="#0f172a">${total.toLocaleString("pt-BR")}</text><text x="50" y="60" text-anchor="middle" font-size="6.5" fill="#64748b">total</text></svg><ul>${legenda}</ul></div>`
}

export function htmlRelatorio(secoes: SecaoRelatorio[], periodo: Periodo, logos: any, emitidoPor?: string) {
  const logosHtml = ["logo_hto", "logo_instituto", "logo_maranhao", "logo_sus"].map(k => (logos?.[k] ? `<img src="${logos[k]}"/>` : "")).join("")
  const nomeCurto = (t: string) => t.split(" —")[0]
  const corpo = secoes.map((s, idx) => {
    const cols = s.kpis.length <= 4 ? s.kpis.length : s.kpis.length === 5 ? 5 : 3
    return `
    <section style="--c:${s.cor}">
      <div class="sec-topo"><span class="num">${String(idx + 1).padStart(2, "0")}</span><h2>${esc(s.titulo)}</h2><span class="per">${esc(periodo.rotulo)}</span></div>
      <div class="kpis" style="grid-template-columns:repeat(${cols},1fr)">${s.kpis.map(k => `
        <div class="kpi"><span class="r">${esc(k.r)}</span><b>${esc(k.v)}</b><i>${k.d ? `${esc(k.d)} do total` : "&nbsp;"}</i></div>`).join("")}
      </div>
      <div class="graficos">
        <div class="caixa grande"><p class="tab-t">${esc(s.serie?.titulo || "Evolução")}</p>${svgBarras(s.serie?.pontos || [], s.cor)}</div>
        <div class="caixa"><p class="tab-t">${esc(s.donut?.titulo || "Distribuição")}</p>${svgRosca(s.donut?.fatias || [])}</div>
      </div>
      <div class="tabelas ${s.tabelas.length > 1 ? "duas" : ""}">${s.tabelas.map(t => {
        const max = Math.max(1, ...t.linhas.map(l => l[1]))
        return `
        <div class="tab">
          <p class="tab-t">${esc(t.titulo)}</p>
          <table><thead><tr><th class="pos">#</th><th>${esc(t.coluna)}</th><th class="barra"></th><th class="n">Qtd.</th></tr></thead><tbody>
          ${t.linhas.length ? t.linhas.map(([n, q], i) => `<tr><td class="pos">${i + 1}</td><td>${esc(n)}</td><td class="barra"><div><i style="width:${(q / max) * 100}%"></i></div></td><td class="n">${q.toLocaleString("pt-BR")}</td></tr>`).join("") : `<tr><td colspan="4" class="vazio">Sem registros no período</td></tr>`}
          </tbody></table>
        </div>`
      }).join("")}</div>
    </section>`
  }).join("")

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>Relatório de indicadores — ${esc(periodo.rotulo)}</title><style>
    @page { size: A4 portrait; margin: 13mm 12mm 15mm; @bottom-left { content: "Ambulatório Digital · HTO Caxias"; font: 7.5pt "Segoe UI", Arial, sans-serif; color: #94a3b8; } @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 7.5pt "Segoe UI", Arial, sans-serif; color: #94a3b8; } }
    * { box-sizing: border-box; }
    body { font-family: "Segoe UI", Arial, sans-serif; color: #1e293b; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; font-size: 9pt; }
    @media screen { body { max-width: 210mm; margin: 0 auto; padding: 14mm 12mm; } }
    .capa { position: relative; overflow: hidden; height: 268mm; break-after: page; display: flex; flex-direction: column; justify-content: space-between; padding: 12mm 12mm 10mm; color: #fff; border-radius: 3mm; background: linear-gradient(155deg, #06292a 0%, #0b4a49 55%, #0e6663 100%); }
    .capa::before { content: ""; position: absolute; width: 150mm; height: 150mm; border-radius: 50%; right: -55mm; top: -45mm; background: radial-gradient(circle, rgba(142,209,204,.28), rgba(142,209,204,0) 68%); }
    .capa::after { content: ""; position: absolute; width: 120mm; height: 120mm; border-radius: 50%; left: -50mm; bottom: 40mm; border: 1.2mm solid rgba(142,209,204,.14); box-shadow: 0 0 0 9mm rgba(142,209,204,.05); }
    .capa > * { position: relative; z-index: 1; }
    .logos { display: inline-flex; gap: 4mm; height: 15mm; align-items: center; background: #fff; border-radius: 2.4mm; padding: 2mm 4mm; } .logos img { height: 100%; width: auto; }
    .capa .topo { display: flex; justify-content: space-between; align-items: center; }
    .inst { text-align: right; font-size: 8pt; line-height: 1.5; color: #a8d8d4; } .inst b { display: block; font-size: 9.5pt; color: #fff; }
    .capa .meio small { display: block; font-size: 8pt; letter-spacing: 3px; text-transform: uppercase; color: #8ed1cc; font-weight: 700; }
    .capa h1 { font-size: 40pt; line-height: 1.05; margin: 4mm 0 5mm; letter-spacing: -1px; font-weight: 700; }
    .capa .traco { width: 24mm; height: 1.4mm; background: #8ed1cc; border-radius: 1mm; margin-bottom: 6mm; }
    .capa .periodo { font-size: 17pt; font-weight: 600; } .capa .datas { font-size: 10pt; color: #a8d8d4; margin-top: 1.5mm; }
    .capa .destaques { display: grid; grid-template-columns: repeat(2, 1fr); gap: 3mm; }
    .capa .dest { display: flex; align-items: center; gap: 3.4mm; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.14); border-left: 1.6mm solid var(--c); border-radius: 2mm; padding: 3mm 4mm; }
    .capa .dest .n { font-size: 8pt; font-weight: 700; color: #8ed1cc; width: 6mm; }
    .capa .dest .t { flex: 1; } .capa .dest .t span { display: block; font-size: 7pt; text-transform: uppercase; letter-spacing: .8px; color: #a8d8d4; font-weight: 700; }
    .capa .dest .t em { font-style: normal; font-size: 10.5pt; font-weight: 600; }
    .capa .dest b { font-size: 17pt; line-height: 1; }
    .capa .rodape-capa { display: flex; justify-content: space-between; font-size: 8pt; color: #a8d8d4; border-top: 1px solid rgba(255,255,255,.18); padding-top: 4mm; }
    .capa .rodape-capa b { color: #fff; font-weight: 600; }
    section { margin-bottom: 8mm; break-inside: avoid; }
    section + section { break-before: page; }
    .sec-topo { display: flex; align-items: center; gap: 3mm; padding: 2.4mm 3.6mm; background: var(--c); color: #fff; border-radius: 2mm; margin-bottom: 4mm; }
    .num { background: rgba(255,255,255,.22); font-weight: 700; font-size: 9pt; padding: .8mm 2.2mm; border-radius: 1.2mm; }
    h2 { margin: 0; font-size: 13pt; flex: 1; } .per { font-size: 8pt; opacity: .85; font-weight: 600; }
    .kpis { display: grid; gap: 3mm; margin-bottom: 4.5mm; }
    .kpi { border: 1px solid #e2e8f0; border-top: 2.5px solid var(--c); border-radius: 2mm; padding: 2.6mm 3.2mm; background: #fff; }
    .kpi .r { display: block; font-size: 6.8pt; text-transform: uppercase; letter-spacing: .7px; color: #64748b; font-weight: 700; }
    .kpi b { display: block; font-size: 18pt; line-height: 1.15; color: var(--c); margin: 1mm 0 .3mm; } .kpi i { font-style: normal; font-size: 7.3pt; color: #94a3b8; }
    .graficos { display: grid; grid-template-columns: 1.7fr 1fr; gap: 4mm; margin-bottom: 4.5mm; }
    .caixa { border: 1px solid #e2e8f0; border-radius: 2mm; padding: 3mm 3.4mm; background: #fff; }
    .tab-t { margin: 0 0 2mm; font-size: 8.5pt; font-weight: 700; color: #334155; }
    .sem-dados { color: #94a3b8; font-style: italic; text-align: center; padding: 12mm 0; font-size: 8pt; }
    .rosca { display: flex; align-items: center; gap: 3mm; } .rosca ul { list-style: none; margin: 0; padding: 0; flex: 1; font-size: 8pt; }
    .rosca li { display: grid; grid-template-columns: 3mm 1fr auto auto; gap: 1.6mm; align-items: center; padding: .9mm 0; } .rosca li i { width: 2.6mm; height: 2.6mm; border-radius: .6mm; } .rosca li b { color: #0f172a; } .rosca li em { font-style: normal; color: #94a3b8; width: 8mm; text-align: right; }
    .tabelas { display: grid; grid-template-columns: 1fr; gap: 4.5mm; } .tabelas.duas { grid-template-columns: 1fr 1fr; }
    table { border-collapse: collapse; width: 100%; font-size: 8pt; }
    th { text-align: left; font-size: 6.8pt; text-transform: uppercase; letter-spacing: .6px; color: #64748b; padding: 1.4mm 1.8mm; border-bottom: 1.5px solid #cbd5e1; }
    td { padding: 1.4mm 1.8mm; border-bottom: 1px solid #edf1f5; } tbody tr:nth-child(even) td { background: #f8fafc; }
    .pos { width: 5mm; color: #94a3b8; font-weight: 700; } .n { text-align: right; font-weight: 700; width: 13mm; color: #0f172a; }
    .barra { width: 20mm; } .barra div { height: 1.9mm; background: #e2e8f0; border-radius: 1mm; overflow: hidden; } .barra i { display: block; height: 100%; background: var(--c); border-radius: 1mm; }
    .vazio { color: #94a3b8; text-align: center; padding: 4mm; font-style: italic; }
    .assin { margin-top: 6mm; font-size: 7.5pt; color: #94a3b8; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 3mm; }
  </style></head><body>
    <div class="capa">
      <div class="topo"><div class="logos">${logosHtml}</div><div class="inst"><b>Hospital de Traumatologia e Ortopedia — Caxias</b>Ambulatório Digital</div></div>
      <div class="meio">
        <small>Gestão e indicadores</small>
        <h1>Relatório de<br/>indicadores</h1>
        <div class="traco"></div>
        <div class="periodo">${esc(periodo.rotulo)}</div>
        <div class="datas">${format(parseISO(periodo.inicio), "dd/MM/yyyy")} a ${format(parseISO(periodo.fim), "dd/MM/yyyy")}</div>
      </div>
      <div class="destaques">${secoes.map((sc, i) => `
        <div class="dest" style="--c:${sc.cor}"><span class="n">${String(i + 1).padStart(2, "0")}</span><div class="t"><span>${esc(sc.kpis[0]?.r || "")}</span><em>${esc(nomeCurto(sc.titulo))}</em></div><b>${esc(sc.kpis[0]?.v ?? "")}</b></div>`).join("")}
      </div>
      <div class="rodape-capa"><span>Emitido em <b>${format(new Date(), "dd/MM/yyyy 'às' HH:mm")}</b>${emitidoPor ? ` por <b>${esc(emitidoPor)}</b>` : ""}</span><span>Ambulatório Digital · HTO Caxias</span></div>
    </div>
    ${corpo}
    <div class="assin">Os registros do paciente de teste não são contabilizados. Documento gerado automaticamente pelo Ambulatório Digital.</div>
    <script>window.onload = function () { setTimeout(function () { window.print(); }, 600); };</script>
  </body></html>`
}
