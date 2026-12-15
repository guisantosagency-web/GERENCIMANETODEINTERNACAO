import type { Consultation, DoctorSlot } from "@/lib/auth-context"

/** Consulta e Retorno usam as mesmas tabelas; o que separa os dois é o tipo (e as vagas, que têm "tipo" próprio). */
export type ModuloConsulta = "Consulta" | "Retorno"

export const ehRetorno = (c: Pick<Consultation, "tipo_consulta">) => c.tipo_consulta === "Retorno"
export const doModulo = (c: Pick<Consultation, "tipo_consulta">, m: ModuloConsulta) => (m === "Retorno") === ehRetorno(c)
export const slotDoModulo = (s: Pick<DoctorSlot, "tipo">, m: ModuloConsulta) => (s.tipo || "Consulta") === m
export const acharVaga = (slots: DoctorSlot[], doctorId: string | number, date: string, m: ModuloConsulta) =>
  slots.find(s => String(s.doctor_id) === String(doctorId) && s.date === date && slotDoModulo(s, m))
