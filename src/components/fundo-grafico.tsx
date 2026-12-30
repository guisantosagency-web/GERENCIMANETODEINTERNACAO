const CRUZES = [
  { x: 8, y: 18, tam: 34, dur: 9 }, { x: 18, y: 72, tam: 22, dur: 11 }, { x: 29, y: 34, tam: 14, dur: 8 },
  { x: 72, y: 14, tam: 18, dur: 10 }, { x: 86, y: 62, tam: 38, dur: 12 }, { x: 93, y: 28, tam: 14, dur: 9 },
  { x: 66, y: 84, tam: 24, dur: 13 }, { x: 40, y: 88, tam: 16, dur: 10 },
]
// um batimento de 300 de largura, repetido para atravessar a tela
const ECG = "M0 60 " + Array.from({ length: 8 }, (_, i) => {
  const x = i * 300
  return `L${x + 90} 60 L${x + 105} 45 L${x + 120} 60 L${x + 140} 60 L${x + 150} 75 L${x + 165} 8 L${x + 182} 100 L${x + 194} 60 L${x + 225} 60 Q${x + 242} 34 ${x + 260} 60 L${x + 300} 60`
}).join(" ")

// fundo claro animado do login e das boas-vindas
// `forte`: traços mais marcados, para ser visto de longe na TV do painel
// `limpo`: sem batimento nem cruzes, para não passar por cima de texto
export function FundoGrafico({ forte = false, limpo = false }: { forte?: boolean; limpo?: boolean }) {
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none">
      {/* manchas de luz se movendo devagar */}
      <div className="hto-luz absolute -top-40 -left-40 h-[55vmax] w-[55vmax] rounded-full bg-[radial-gradient(circle,rgba(29,78,216,0.14),transparent_65%)]" />
      <div className="hto-luz absolute -bottom-52 -right-40 h-[60vmax] w-[60vmax] rounded-full bg-[radial-gradient(circle,rgba(29,78,216,0.12),transparent_65%)]" style={{ animationDelay: "-12s" }} />
      {/* malha de pontos */}
      <div className="absolute inset-0 [mask-image:radial-gradient(circle_at_center,black,transparent_80%)]" style={{ backgroundImage: "radial-gradient(rgba(15,23,42,0.14) 1px, transparent 1px)", backgroundSize: "28px 28px" }} />
      {/* ondas saindo do centro */}
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className={`hto-onda absolute left-1/2 top-1/2 h-[90vmax] w-[90vmax] -ml-[45vmax] -mt-[45vmax] rounded-full ${forte ? "border-4 border-[#1d4ed8]/40" : "border border-[#1d4ed8]/25"}`} style={{ animationDelay: `-${i * 3}s` }} />
      ))}
      {/* linha de batimento cardíaco */}
      {!limpo && (
      <svg viewBox="0 0 2400 120" preserveAspectRatio="none" className={`absolute inset-x-0 w-full -translate-y-1/2 ${forte ? "top-[86%] h-56" : "top-1/2 h-40"}`}>
        <path d={ECG} fill="none" stroke="#1d4ed8" strokeOpacity={forte ? 0.3 : 0.14} strokeWidth={forte ? 3 : 2} vectorEffect="non-scaling-stroke" />
        <path d={ECG} pathLength={1000} fill="none" stroke="#1d4ed8" strokeWidth={forte ? 7 : 2.5} strokeLinecap="round" strokeDasharray="140 860" className="hto-pulso" />
      </svg>
      )}
      {/* cruzes flutuando */}
      {/* nas telas fortes, as cruzes ficam só nas laterais, longe do texto */}
      {!limpo && CRUZES.filter((c) => !forte || c.x < 20 || c.x > 70).map((c, i) => (
        <svg key={i} viewBox="0 0 24 24" className="hto-flutua absolute" style={{ left: `${c.x}%`, top: `${c.y}%`, width: c.tam * (forte ? 2 : 1), height: c.tam * (forte ? 2 : 1), animationDuration: `${c.dur}s` }}>
          <path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z" fill="#1d4ed8" fillOpacity={forte ? 0.55 : 0.35} />
        </svg>
      ))}
      <style>{"@keyframes hto-luz{50%{transform:translate(8vw,6vh) scale(1.12)}}@keyframes hto-onda{from{transform:scale(.2);opacity:1}to{transform:scale(1.3);opacity:0}}@keyframes hto-pulso{from{stroke-dashoffset:1000}to{stroke-dashoffset:0}}@keyframes hto-flutua{50%{transform:translateY(-22px) rotate(12deg)}}.hto-luz{animation:hto-luz 24s ease-in-out infinite}.hto-onda{animation:hto-onda 12s linear infinite}.hto-pulso{animation:hto-pulso 6s linear infinite}.hto-flutua{animation:hto-flutua ease-in-out infinite}@media (prefers-reduced-motion:reduce){.hto-luz,.hto-onda,.hto-pulso,.hto-flutua{animation:none}}"}</style>
    </div>
  )
}
