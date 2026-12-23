import type { Language } from '../language'

const tones = {
  amber: 'bg-[#fef3c7] text-[#92400e]',
  blue: 'bg-[#dbeafe] text-[#1e40af]',
  green: 'bg-[#d1fae5] text-[#065f46]',
  gray: 'bg-[#f1f5f9] text-[#475569]',
  red: 'bg-[#fee2e2] text-[#991b1b]',
  orange: 'bg-[#ffedd5] text-[#9a3412]',
  slate: 'bg-[#e2e8f0] text-[#1e293b]',
}

const statuses = {
  pending: { en: 'Pending', bg: 'Изчаква потвърждение', tone: 'amber' },
  confirmed: { en: 'Confirmed', bg: 'Потвърдена', tone: 'blue' },
  checked_in: { en: 'Checked-in', bg: 'Настанени', tone: 'green' },
  checked_out: { en: 'Checked-out', bg: 'Напуснали', tone: 'gray' },
  cancelled: { en: 'Cancelled', bg: 'Отменена', tone: 'red' },
  clean: { en: 'Clean', bg: 'Чиста', tone: 'green' },
  dirty: { en: 'Dirty', bg: 'За почистване', tone: 'red' },
  cleaning: { en: 'Cleaning', bg: 'Почиства се', tone: 'amber' },
  out_of_service: { en: 'Out of service', bg: 'Извън експлоатация', tone: 'slate' },
  unpaid: { en: 'Unpaid', bg: 'Неплатено', tone: 'red' },
  deposit: { en: 'Deposit', bg: 'Капаро', tone: 'orange' },
  partially_paid: { en: 'Partially paid', bg: 'Частично платено', tone: 'amber' },
  fully_paid: { en: 'Fully paid', bg: 'Платено изцяло', tone: 'green' },
} as const

export type Status = keyof typeof statuses

export default function StatusBadge({ status, language }: { status: Status; language: Language }) {
  const { tone, ...labels } = statuses[status]
  return (
    <span
      lang={language}
      className={`inline-block max-w-full rounded-lg px-2.5 py-1 text-center text-xs font-semibold ${tones[tone]}`}
    >
      {labels[language]}
    </span>
  )
}
