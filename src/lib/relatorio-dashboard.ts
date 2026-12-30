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
    id: "internacoes", titulo: "Internações", cor: "#1d4ed8",
    serie: serieTemporal(l.map(p => ({ data: paraIsoData(p.data), hora: p.horario })), periodo, "Internações"),
    donut: { titulo: "Destino", fatias: fatias([["UTI", uti, "#dc2626"], ["Enfermaria", l.length - uti, "#1d4ed8"]]) },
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
      const cores = ["#475569", "#0b5d5b", "#1d4ed8", "#d97706", "#0891b2"]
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
const num = (v: string | number) => (typeof v === "number" ? v.toLocaleString("pt-BR") : esc(v))
const parte = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1).replace(".", ",")}%` : "0%")
const AZUIS = ["#1e3a8a", "#3b82f6", "#bfdbfe"]

function svgBarras(pontos: [string, number][]) {
  const W = 680, H = 125, base = 100, topo = 20
  const max = Math.max(1, ...pontos.map(p => p[1]))
  const larg = W / Math.max(1, pontos.length)
  const passo = Math.ceil(pontos.length / 16)
  const barras = pontos.map(([r, v], i) => {
    const h = (v / max) * (base - topo), w = Math.min(46, larg * 0.62), x = i * larg + (larg - w) / 2, meio = (x + w / 2).toFixed(1)
    return `<rect x="${x.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(h, v ? 1.5 : 0).toFixed(1)}" fill="${v === max ? "#1e3a8a" : "#7a9be8"}"/>` +
      (v && (pontos.length <= 16 || v === max) ? `<text x="${meio}" y="${(base - h - 5).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="600" fill="#0f172a">${num(v)}</text>` : "") +
      (i % passo === 0 ? `<text x="${meio}" y="${base + 16}" text-anchor="middle" font-size="11" fill="#475569">${esc(r)}</text>` : "")
  }).join("")
  return `<svg viewBox="0 0 ${W} ${H}" width="100%">${barras}<line x1="0" x2="${W}" y1="${base}" y2="${base}" stroke="#0f172a" stroke-width="1"/></svg>`
}

/** Distribuição em uma única barra horizontal, com legenda por extenso. */
function faixaDistribuicao(fatias: { r: string; v: number; cor: string }[]) {
  const total = fatias.reduce((a, f) => a + f.v, 0)
  if (!total) return ""
  const cor = (i: number) => AZUIS[i % AZUIS.length]
  return `<div class="faixa">${fatias.map((f, i) => `<i style="width:${(f.v / total) * 100}%;background:${cor(i)}"></i>`).join("")}</div>
    <ul class="legenda">${fatias.map((f, i) => `<li><i style="background:${cor(i)}"></i>${esc(f.r)} <b>${num(f.v)}</b> <em>${parte(f.v, total)}</em></li>`).join("")}</ul>`
}

/** Total que serve de 100% para cada tabela. Zero = sem percentual (na triagem um paciente marca vários exames). */
function baseDaTabela(s: SecaoRelatorio, i: number) {
  if (s.id === "triagem") return 0
  const k = s.id === "entrega" ? i + 1 : s.id === "admin" ? i : 0
  return Number(s.kpis[k]?.v) || 0
}
const MES_EXTENSO: Record<string, string> = { Jan: "janeiro", Fev: "fevereiro", Mar: "março", Abr: "abril", Mai: "maio", Jun: "junho", Jul: "julho", Ago: "agosto", Set: "setembro", Out: "outubro", Nov: "novembro", Dez: "dezembro" }

const UNIDADE: Record<ModuloRelatorio, [string, string]> = {
  internacoes: ["internação", "internações"], consulta: ["consulta", "consultas"], retorno: ["retorno", "retornos"], exames: ["exame", "exames"],
  entrega: ["exame", "exames"], triagem: ["triagem", "triagens"], admin: ["internação", "internações"],
}
/** Como cada tabela vira frase no resumo do módulo. */
const DESTAQUE: Record<string, string> = {
  "Cidades de origem": "Cidade com mais pacientes", "Procedência": "Procedência mais comum", "Por médico": "Médico com mais atendimentos agendados",
  "Por recepcionista": "Quem mais agendou", "Procedimentos": "Tipo de exame mais frequente", "Municípios": "Município com mais exames",
  "Quem entregou": "Quem mais entregou resultados", "Aguardando entrega, por exame": "Exame com mais resultados aguardando entrega",
  "Exames mais solicitados na triagem": "Exame mais solicitado", "Internações por recepcionista": "Quem mais registrou internações",
  "Consultas e retornos por recepcionista": "Quem mais agendou consultas e retornos",
}

export function htmlRelatorio(secoes: SecaoRelatorio[], periodo: Periodo, logos: any, emitidoPor?: string) {
  const logosHtml = ["logo_hto", "logo_instituto", "logo_maranhao", "logo_sus"].map(k => (logos?.[k] ? `<img src="${logos[k]}" alt=""/>` : "")).join("")
  const emissao = format(new Date(), "dd/MM/yyyy 'às' HH:mm")
  const datas = `${format(parseISO(periodo.inicio), "dd/MM/yyyy")} a ${format(parseISO(periodo.fim), "dd/MM/yyyy")}`
  const nomeCurto = (t: string) => t.split(" —")[0]
  const temDados = (s: SecaoRelatorio) => s.kpis.some(k => typeof k.v === "number" && k.v > 0)
  const com = secoes.filter(temDados)
  const sem = secoes.filter(s => !temDados(s))

  const corpo = com.map((s, idx) => {
    const pontos = s.serie?.pontos || []
    const soma = pontos.reduce((a, p) => a + p[1], 0)
    const pico = pontos.reduce((a, p) => (p[1] > a[1] ? p : a), ["", 0] as [string, number])
    const principal = s.kpis[0]
    // Resumo em frases completas, só com números que o próprio relatório já traz
    const [um, varios] = UNIDADE[s.id]
    const qtd = (n: number) => `${num(n)} ${n === 1 ? um : varios}`
    const frases = [`Total no período: <b>${qtd(Number(principal.v) || 0)}</b>.`]
    if (pontos.length > 1 && pico[1] > 0) {
      const nome = (r: string) => MES_EXTENSO[r] || (r.endsWith("h") ? r : `dia ${r}`)
      const picos = pontos.filter(p => p[1] === pico[1]).map(p => nome(p[0]))
      const quando = picos.length > 1 ? `${picos.slice(0, -1).join(", ")} e ${picos[picos.length - 1]}` : picos[0]
      frases.push(`Maior movimento: <b>${esc(quando)}</b>, com ${qtd(pico[1])}${picos.length > 1 ? " cada" : ""}.`)
    }
    s.tabelas.forEach((t, i) => {
      const [primeiro] = t.linhas
      if (!primeiro) return
      const base = baseDaTabela(s, i)
      const unidade = s.id === "triagem" || t.titulo.startsWith("Consultas e retornos") ? "" : ` ${primeiro[1] === 1 ? um : varios}`
      frases.push(`${esc(DESTAQUE[t.titulo] || t.titulo)}: <b>${esc(primeiro[0])}</b>, com ${num(primeiro[1])}${unidade}${base ? ` (${parte(primeiro[1], base)} do total)` : ""}.`)
    })
    return `
    <section class="modulo">
      <div class="abre">
        <h2><span>${idx + 1}.</span> ${esc(nomeCurto(s.titulo))}</h2>
        <ul class="texto">${frases.map(f => `<li>${f}</li>`).join("")}</ul>
        <table class="indic"><tbody><tr>${s.kpis.map(k => `<td><b>${num(k.v)}</b><span>${esc(k.r)}</span>${k.d ? `<em>${esc(k.d.replace(".", ","))}</em>` : ""}</td>`).join("")}</tr></tbody></table>
      </div>
      ${soma > 0 ? `<figure><figcaption>${esc(s.serie!.titulo)}</figcaption>${svgBarras(pontos)}</figure>` : ""}
      ${s.donut?.fatias.length ? `<figure><figcaption>${esc(s.donut.titulo)}</figcaption>${faixaDistribuicao(s.donut.fatias)}</figure>` : ""}
      <div class="tabelas">${s.tabelas.map((t, i) => {
        if (!t.linhas.length) return ""
        const base = baseDaTabela(s, i)
        const demais = base - t.linhas.reduce((a, l) => a + l[1], 0)
        const linha = (nome: string, q: number, classe = "") => `<tr class="${classe}"><td>${esc(nome)}</td><td class="n">${num(q)}</td>${base ? `<td class="n p">${parte(q, base)}</td>` : ""}</tr>`
        return `
        <table class="lista">
          <thead><tr><th colspan="3" class="nome-tabela">${esc(t.titulo)}</th></tr><tr><th>${esc(t.coluna)}</th><th class="n">Qtd.</th>${base ? `<th class="n">%</th>` : ""}</tr></thead>
          <tbody>${t.linhas.map(([n, q]) => linha(n, q)).join("")}${base && demais > 0 ? linha("Demais", demais) : ""}${base ? linha("Total", base, "total") : ""}</tbody>
        </table>`
      }).join("")}</div>
    </section>`
  }).join("")

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><title>Relatório de indicadores — ${esc(datas)}</title><style>
    @page { size: A4 portrait; margin: 10mm 16mm 12mm; @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 7.5pt "Segoe UI", Arial, sans-serif; color: #475569; } }
    * { box-sizing: border-box; }
    body { font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; margin: 0; font-size: 9.5pt; line-height: 1.5; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .fixo-topo, .fixo-pe { position: fixed; left: 0; right: 0; } .fixo-topo { top: 0; } .fixo-pe { bottom: 0; }
    .timbre { display: flex; justify-content: space-between; align-items: center; gap: 6mm; height: 21mm; padding-bottom: 3mm; border-bottom: .8mm solid #1e3a8a; }
    .logos { display: flex; gap: 5mm; align-items: center; height: 17mm; } .logos img { max-height: 100%; max-width: 34mm; width: auto; }
    .inst { text-align: right; font-size: 8pt; line-height: 1.45; color: #475569; } .inst b { display: block; font-size: 10.5pt; color: #1e3a8a; }
    .pe { border-top: .3mm solid #94a3b8; padding-top: 2mm; height: 8mm; font-size: 7.3pt; color: #475569; }
    table { border-collapse: collapse; width: 100%; }
    .folha > thead > tr > td, .folha > tfoot > tr > td, .folha > tbody > tr > td { padding: 0; border: 0; } .esp-topo { height: 29mm; } .esp-pe { height: 12mm; }
    .titulo { text-align: center; margin: 2mm 0 8mm; }
    .titulo h1 { margin: 0; font-size: 20pt; line-height: 1.15; color: #1e3a8a; } .titulo p { margin: 1mm 0 0; color: #475569; font-size: 9pt; }
    h2 { font-size: 13pt; color: #1e3a8a; margin: 0 0 2.5mm; padding-bottom: 1.5mm; border-bottom: .35mm solid #1e3a8a; } h2 span { margin-right: 1.5mm; }
    h3 { font-size: 10pt; margin: 0 0 2mm; color: #1e3a8a; text-transform: uppercase; letter-spacing: .6px; }
    .texto { margin: 0 0 4mm; padding-left: 4.5mm; line-height: 1.45; }
    th { text-align: left; font-size: 7.5pt; text-transform: uppercase; letter-spacing: .5px; color: #475569; font-weight: 700; padding: 1.6mm 2mm; border-bottom: .35mm solid #0f172a; }
    td { padding: 1.5mm 2mm; border-bottom: .2mm solid #d7dee9; vertical-align: top; }
    .n { text-align: right; white-space: nowrap; width: 22mm; font-variant-numeric: tabular-nums; } .p { color: #475569; }
    .resumo td { padding: 2.4mm 2mm; } .resumo td.n { font-weight: 700; font-size: 11pt; }
    .indic { table-layout: fixed; margin-bottom: 4mm; border-top: .35mm solid #1e3a8a; border-bottom: .35mm solid #1e3a8a; background: #f4f7fd; }
    .indic td { border: 0; border-left: .2mm solid #cbd5e1; text-align: center; padding: 2mm 1.5mm; } .indic td:first-child { border-left: 0; }
    .indic b { display: block; font-size: 17pt; line-height: 1.15; color: #1e3a8a; } .indic span { display: block; font-size: 7.5pt; color: #334155; line-height: 1.3; margin-top: 1mm; } .indic em { display: block; font-style: normal; font-size: 7pt; color: #64748b; }
    figure { margin: 0 0 3mm; break-inside: avoid; } figcaption { font-weight: 700; font-size: 9pt; margin-bottom: 2mm; }
    .faixa { display: flex; height: 6mm; gap: .5mm; } .faixa i { display: block; height: 100%; }
    .legenda { list-style: none; display: flex; flex-wrap: wrap; gap: 2mm 7mm; margin: 2.5mm 0 0; padding: 0; font-size: 8.5pt; } .legenda i { display: inline-block; width: 2.8mm; height: 2.8mm; margin-right: 1.5mm; } .legenda em { font-style: normal; color: #64748b; }
    .tabelas { display: grid; grid-template-columns: 1fr 1fr; gap: 0 7mm; align-items: start; } .lista { margin-bottom: 4mm; font-size: 8pt; line-height: 1.35; } .lista td { padding: .7mm 1.5mm; } .lista th { padding: 1.2mm 1.5mm; } .lista .n { width: 12mm; } .lista .nome-tabela { padding: 0 0 1mm; } .lista tr { break-inside: avoid; } .nome-tabela { border: 0; text-transform: none; letter-spacing: 0; font-size: 9pt; color: #0f172a; padding: 0 0 1mm; }
    .total td { font-weight: 700; border-bottom: .35mm solid #0f172a; }
    .modulo { break-before: page; } .tabelas { break-inside: avoid; } .abre { break-inside: avoid; }
    .nota { margin-top: 3mm; font-size: 8pt; color: #475569; }
    .assinaturas { display: grid; grid-template-columns: 1fr 1fr; gap: 18mm; margin-top: 12mm; break-inside: avoid; } .assinaturas div { border-top: .25mm solid #0f172a; padding-top: 2mm; text-align: center; font-size: 8pt; }
    @media screen { .modulo { margin-top: 16mm; padding-top: 8mm; border-top: 2px dashed #cbd5e1; } html { background: #e2e8f0; } body { width: 210mm; margin: 8mm auto; padding: 14mm 16mm; background: #fff; box-shadow: 0 2px 16px rgba(15,23,42,.18); } .fixo-topo, .fixo-pe { position: static; } .esp-topo, .esp-pe { height: 0; } .fixo-topo { margin-bottom: 8mm; } .fixo-pe { margin-top: 10mm; } .folha { display: block; } .fixo-pe { order: 9; } body { display: flex; flex-direction: column; } }
  </style></head><body>
    <div class="fixo-topo"><div class="timbre"><div class="logos">${logosHtml}</div><div class="inst"><b>Hospital de Traumatologia e Ortopedia — Caxias</b>Ambulatório Digital<br/>Atendimento pelo SUS</div></div></div>
    <table class="folha"><thead><tr><td><div class="esp-topo"></div></td></tr></thead><tfoot><tr><td><div class="esp-pe"></div></td></tr></tfoot><tbody><tr><td>
      <div class="titulo"><h1>Relatório de indicadores</h1><p>Período de ${datas}</p></div>
      <h3>Síntese do período</h3>
      <table class="resumo"><thead><tr><th>Módulo</th><th>Indicador</th><th class="n">Total</th></tr></thead><tbody>
        ${com.map((s, i) => `<tr><td>${i + 1}. ${esc(nomeCurto(s.titulo))}</td><td>${esc(s.kpis[0].r)}</td><td class="n">${num(s.kpis[0].v)}</td></tr>`).join("")}
      </tbody></table>
      ${sem.length ? `<p class="nota">Sem registros no período: ${sem.map(s => esc(nomeCurto(s.titulo))).join(", ")}.</p>` : ""}
      ${corpo}
      <div class="assinaturas"><div>${esc(emitidoPor || "")}<br/>Responsável pela emissão</div><div><br/>Direção</div></div>
    </td></tr></tbody></table>
    <div class="fixo-pe"><div class="pe">Hospital de Traumatologia e Ortopedia — Caxias · Documento gerado pelo Ambulatório Digital em ${emissao}</div></div>
    <script>window.onload = function () { setTimeout(function () { window.print(); }, 600); };</script>
  </body></html>`
}
