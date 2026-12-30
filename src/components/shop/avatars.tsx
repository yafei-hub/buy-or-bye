import type { PersonaKey } from "@/lib/ai/types";

/** 三位董事头像：小理（蓝黑猫头鹰）、小钱（黄白小猫）、小乐（白灰小狗），低饱和配色 */
export function PersonaAvatar({ k, size = 48 }: { k: PersonaKey; size?: number }) {
  if (k === "li") {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="35" r="22" fill="#4d6080" />
        <ellipse cx="32" cy="43" rx="13" ry="11" fill="#63779a" opacity=".85" />
        <path d="M13 22 L15 9 L25 17 Z" fill="#3c4d6a" />
        <path d="M51 22 L49 9 L39 17 Z" fill="#3c4d6a" />
        <circle cx="23" cy="32" r="9" fill="#f4efe2" stroke="#2f3f59" strokeWidth="2" />
        <circle cx="41" cy="32" r="9" fill="#f4efe2" stroke="#2f3f59" strokeWidth="2" />
        <circle cx="24" cy="33" r="4" fill="#2c3b53" />
        <circle cx="40" cy="33" r="4" fill="#2c3b53" />
        <circle cx="25.4" cy="31.4" r="1.3" fill="#fff" />
        <circle cx="41.4" cy="31.4" r="1.3" fill="#fff" />
        <path d="M28 38 L32 43 L36 38 Z" fill="#e3b154" />
        <path d="M22 56 q4 5 10 5 M42 56 q-4 5 -10 5" stroke="#e3b154" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      </svg>
    );
  }
  if (k === "qian") {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <path d="M14 25 L13 9 L27 18 Z" fill="#f3dc9f" />
        <path d="M50 25 L51 9 L37 18 Z" fill="#f3dc9f" />
        <path d="M17 21 L16.4 14 L23 18.6 Z" fill="#efa993" />
        <path d="M47 21 L47.6 14 L41 18.6 Z" fill="#efa993" />
        <circle cx="32" cy="35" r="21" fill="#f6e2a8" />
        <ellipse cx="32" cy="41" rx="12" ry="9" fill="#fbf0cf" />
        <path d="M21 33 q4 4.5 8 0" stroke="#5b4736" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d="M35 33 q4 4.5 8 0" stroke="#5b4736" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d="M29.5 38.5 L34.5 38.5 L32 41.5 Z" fill="#e08776" />
        <path d="M32 41.5 q0 3 -4 4 M32 41.5 q0 3 4 4" stroke="#5b4736" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <circle cx="19" cy="40" r="3.4" fill="#f0b6a0" opacity=".65" />
        <circle cx="45" cy="40" r="3.4" fill="#f0b6a0" opacity=".65" />
        <path d="M13 37 L6 35 M13 41 L6 42 M51 37 L58 35 M51 41 L58 42" stroke="#8a7a66" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="13" cy="34" rx="8" ry="15" transform="rotate(-14 13 34)" fill="#b7b0a8" />
      <ellipse cx="51" cy="34" rx="8" ry="15" transform="rotate(14 51 34)" fill="#b7b0a8" />
      <circle cx="32" cy="34" r="20" fill="#f3f1ee" />
      <ellipse cx="32" cy="42" rx="11" ry="8" fill="#fbfaf8" />
      <circle cx="24" cy="31" r="3" fill="#3c3c3c" />
      <circle cx="40" cy="31" r="3" fill="#3c3c3c" />
      <circle cx="25" cy="30" r="1" fill="#fff" />
      <circle cx="41" cy="30" r="1" fill="#fff" />
      <ellipse cx="32" cy="38" rx="4.4" ry="3.2" fill="#3c3c3c" />
      <path d="M32 41.5 q0 4 -5 4.5 M32 41.5 q0 4 5 4.5" stroke="#3c3c3c" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <rect x="29" y="46.5" width="6" height="6" rx="3" fill="#e9908f" />
    </svg>
  );
}

export const PERSONA_META: Record<PersonaKey, { name: string; role: string; color: string; tint: string }> = {
  li: { name: "小理", role: "核对规格和用途", color: "#4d6080", tint: "#dfe6f1" },
  qian: { name: "小钱", role: "核算预算和价差", color: "#c79a3c", tint: "#f6ecd2" },
  le: { name: "小乐", role: "关注审美与个人偏好", color: "#8a8078", tint: "#ece8e3" },
};
