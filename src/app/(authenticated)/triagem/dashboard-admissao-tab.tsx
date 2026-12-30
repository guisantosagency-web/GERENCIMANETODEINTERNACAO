"use client"

import { useState, useEffect } from "react"
import { format } from "date-fns"
import { createBrowserClient } from "@supabase/ssr"
import { ehPacienteTeste } from "@/lib/paciente-teste"
import { dentroDoPeriodo, type Periodo } from "@/lib/periodo"
import { Bloco, EstadoVazio, Grade, ICONES } from "@/components/pagina"
import { Secao, Ranking, Carregando, Evolucao, montarSerie } from "@/components/central-dashboards/ui"
import { FileHeart, Droplet, Cigarette } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FaixaStatus } from "./faixa"

function getSupabase() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
}

export default function DashboardAdmissaoTab({ periodoGlobal }: { periodoGlobal?: Periodo } = {}) {
  const [dataTodos, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState(false)
  const [recarga, setRecarga] = useState(0)

  useEffect(() => {
    async function fetchData() {
      setLoading(true)
      setErro(false)
      try {
        const supabase = getSupabase()
        const { data: admissions, error } = await supabase.from('nursing_admissions').select('*').order('created_at', { ascending: false })
        if (error) setErro(true)
        else if (admissions) setData(admissions.filter((a: any) => !ehPacienteTeste(a.patient_name, a.cpf)))
      } catch {
        setErro(true)
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [recarga])

  const data = periodoGlobal ? dataTodos.filter(d => d.created_at && dentroDoPeriodo(format(new Date(d.created_at), "yyyy-MM-dd"), periodoGlobal)) : dataTodos

  // Calc Indicators
  const totalAdmissoes = data.length
  
  const comJejum = data.filter(d => d.jejum_status === 'sim').length
  
  const statsComorbidades = [
    { name: "Hipertensão", value: data.filter(d => d.comorbidades?.hipertensao?.checked === 'sim').length },
    { name: "Diabetes", value: data.filter(d => d.comorbidades?.diabetes?.checked === 'sim').length },
    { name: "Cardiopata", value: data.filter(d => d.comorbidades?.cardiopata?.checked === 'sim').length },
    { name: "Resp. Crônica", value: data.filter(d => d.comorbidades?.doenca_respiratoria?.checked === 'sim').length },
  ].sort((a,b) => b.value - a.value)

  const statsHabitos = [
    { name: "Tabagistas", value: data.filter(d => d.habitos_vida?.tabagista?.checked === 'sim').length },
    { name: "Etilistas", value: data.filter(d => d.habitos_vida?.etilista?.checked === 'sim').length },
  ]

  const totalComorbidades = statsComorbidades.reduce((acc, curr) => acc + curr.value, 0)

  const serie = montarSerie(data.filter(d => d.created_at).map(d => ({ data: format(new Date(d.created_at), "yyyy-MM-dd") })), "mes", [])

  if (loading) return <Carregando />
  if (erro) return (
    <div role="alert">
      <EstadoVazio icon={ICONES.alerta} titulo="Não foi possível carregar os indicadores" dica="Verifique a conexão e tente novamente.">
        <Button onClick={() => setRecarga(n => n + 1)}><ICONES.atualizar aria-hidden /> Tentar de novo</Button>
      </EstadoVazio>
    </div>
  )

  const ranking = (lista: { name: string; value: number }[]) =>
    lista.some(s => s.value > 0) ? [...lista].sort((a, b) => b.value - a.value).map(s => ({ nome: s.name, qtd: s.value })) : []

  return (
    <Grade className="items-stretch">
      <Bloco largura={4} className="md:col-span-12 xl:col-span-4 flex flex-col">
        <Secao icon={ICONES.formulario} titulo="Admissões">
          <FaixaStatus
            rotulo="Indicadores de admissão"
            itens={[
              { titulo: "Total de admissões", valor: totalAdmissoes, detalhe: "Até o momento", icon: ICONES.formulario },
              { titulo: "Em jejum", valor: comJejum, detalhe: totalAdmissoes > 0 ? `${Math.round((comJejum / totalAdmissoes) * 100)}% do total` : "0% do total", icon: Droplet },
              { titulo: "Comorbidades", valor: totalComorbidades, detalhe: "Riscos mapeados", icon: ICONES.atividade },
              { titulo: "Tabagistas e etilistas", valor: statsHabitos.reduce((acc, curr) => acc + curr.value, 0), detalhe: "Hábitos de risco", icon: Cigarette },
            ]}
          />
        </Secao>
        <Secao className="flex-1" icon={Cigarette} titulo="Hábitos de vida" detalhe="Riscos declarados">
          <Ranking itens={ranking(statsHabitos)} vazio="Nenhum hábito de risco registrado no período." />
        </Secao>
      </Bloco>
      <Bloco largura={8} className="flex flex-col">
        <Secao className="flex-1 flex flex-col" icon={ICONES.grafico} titulo="Admissões por mês">
          <Evolucao serie={serie} />
        </Secao>
        <Secao icon={FileHeart} titulo="Comorbidades mais frequentes" detalhe="Principais problemas de saúde informados">
          <Ranking itens={ranking(statsComorbidades)} vazio="Nenhuma comorbidade registrada no período." />
        </Secao>
      </Bloco>
    </Grade>
  )
}
