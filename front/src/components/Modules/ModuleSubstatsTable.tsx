/**
 * 파일명: thetower/front/src/components/Modules/ModuleSubstatsTable.tsx
 * 용도: 모듈 4개 슬롯(대포·방어구·발전기·코어)의 전체 서브옵션 수치표 (Common ~ Ancestral)
 * 기능: module_reroll_data.ts 기반 6등급 수치 표시, 한글/영문 병기, 슬롯 필터, 검색, 뽑기 밴 영향 옵션 강조
 */
import { useState, useMemo } from 'react';
import { Search, Target, Shield, Zap, Cpu, Table2, Lightbulb, ChevronDown, ChevronUp } from 'lucide-react';
import {
  CANNON_SUB_EFFECTS,
  ARMOR_SUB_EFFECTS,
  GENERATOR_SUB_EFFECTS,
  CORE_SUB_EFFECTS,
  SUBSTAT_KR_NAME,
} from '../../data/module_reroll_data';

const RARITY_COLS = [
  { label: '일반', en: 'Common', color: 'text-slate-300', headerBg: 'bg-slate-800/70' },
  { label: '희귀', en: 'Rare', color: 'text-sky-400', headerBg: 'bg-sky-950/60' },
  { label: '에픽', en: 'Epic', color: 'text-purple-400', headerBg: 'bg-purple-950/60' },
  { label: '전설', en: 'Legendary', color: 'text-amber-300', headerBg: 'bg-amber-950/50' },
  { label: '신화', en: 'Mythic', color: 'text-rose-400', headerBg: 'bg-rose-950/50' },
  { label: '선조', en: 'Ancestral', color: 'text-emerald-400', headerBg: 'bg-emerald-950/50' },
];

type SlotFilter = 'all' | 'cannon' | 'armor' | 'generator' | 'core';

const SECTIONS = [
  {
    id: 'cannon' as const,
    label: '공격 (대포)',
    en: 'Cannon',
    icon: Target,
    accent: 'text-rose-400',
    border: 'border-rose-500/30',
    bg: 'bg-rose-500/10',
    note: '일반 5종 + 희귀 5종 = 10종 (뽑기 밴 전환 불가)',
    items: CANNON_SUB_EFFECTS,
  },
  {
    id: 'armor' as const,
    label: '방어구',
    en: 'Armor',
    icon: Shield,
    accent: 'text-blue-400',
    border: 'border-blue-500/30',
    bg: 'bg-blue-500/10',
    note: '일반 3종 + 희귀(지뢰) 3종 = 6종 (뽑기 밴 5패턴)',
    items: ARMOR_SUB_EFFECTS,
  },
  {
    id: 'generator' as const,
    label: '발전기',
    en: 'Generator',
    icon: Zap,
    accent: 'text-yellow-400',
    border: 'border-yellow-500/30',
    bg: 'bg-yellow-500/10',
    note: '일반 7종 (뽑기 밴 전환 불가)',
    items: GENERATOR_SUB_EFFECTS,
  },
  {
    id: 'core' as const,
    label: '코어',
    en: 'Core',
    icon: Cpu,
    accent: 'text-purple-400',
    border: 'border-purple-500/30',
    bg: 'bg-purple-500/10',
    note: '일반 8종 + 희귀 1종 = 9종 (뽑기 밴 3패턴)',
    items: CORE_SUB_EFFECTS,
  },
];

function formatSubstatVal(val: number | null, unit: string): string {
  if (val === null || val === undefined) return '-';
  const sign = val > 0 && unit !== 'x' ? '+' : '';
  if (unit === 'x') return `+${val}x`;
  return `${sign}${val}${unit}`;
}

export default function ModuleSubstatsTable() {
  const [slotFilter, setSlotFilter] = useState<SlotFilter>('all');
  const [search, setSearch] = useState('');
  const [onlyCommonStart, setOnlyCommonStart] = useState(false);
  const [showTip, setShowTip] = useState(true);

  const q = search.trim().toLowerCase();

  const visibleSections = useMemo(() => {
    return SECTIONS.filter((sec) => slotFilter === 'all' || sec.id === slotFilter)
      .map((sec) => ({
        ...sec,
        filteredItems: sec.items.filter((item) => {
          if (onlyCommonStart && item.values[0] === null) return false;
          if (!q) return true;
          const kr = (SUBSTAT_KR_NAME[item.id] || '').toLowerCase();
          return kr.includes(q) || item.name.toLowerCase().includes(q) || item.id.toLowerCase().includes(q);
        }),
      }))
      .filter((sec) => sec.filteredItems.length > 0);
  }, [slotFilter, q, onlyCommonStart]);

  return (
    <div className="mt-5 space-y-5 text-slate-200">
      {/* 부옵션 맞추는 팁 카드 */}
      <div className="bg-slate-900/80 border border-emerald-500/30 rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowTip((v) => !v)}
          className="w-full px-5 py-3.5 bg-emerald-950/30 hover:bg-emerald-950/45 transition-colors flex items-center justify-between gap-2 text-left"
        >
          <div className="flex items-center gap-2">
            <Lightbulb size={18} className="text-emerald-400 shrink-0" />
            <span className="text-sm sm:text-base font-bold text-emerald-300">
              부옵션 맞추는 팁 — 왜 &apos;일반&apos;이 있는 옵션부터 선조로 맞추고 갈까?
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-xs text-slate-400 shrink-0">
            {showTip ? '접기' : '펼치기'}
            {showTip ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </span>
        </button>

        {showTip && (
          <div className="px-5 py-4 space-y-4 text-xs sm:text-sm text-slate-300 leading-relaxed border-t border-emerald-500/20">
            <p>
              모듈 부옵션 리롤은 <strong className="text-white">① 등급을 먼저 추첨(일반·희귀 확률이 압도적)</strong>한 뒤,{' '}
              <strong className="text-white">② 해당 등급에서 아직 안 나온 옵션 중 하나를 선택</strong>하는 방식으로 슬롯마다 순서대로 진행됩니다.
              이 구조 때문에 <strong className="text-emerald-300">일반(Common) 등급이 존재하는 필수 옵션부터 먼저 선조로 맞춰 잠그고</strong>{' '}
              나머지 옵션을 뽑는 것이 리롤 파편을 크게 아끼는 핵심 전략입니다.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-1.5">
                <div className="font-bold text-amber-300 text-xs sm:text-sm">1. 앞 슬롯 저등급 선점(방해) 방지</div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  한 번의 리롤에서 앞 슬롯에 이미 뽑힌 옵션은 뒷 슬롯에 중복 등장하지 않습니다. 일반이 있는 옵션은 앞 슬롯에서{' '}
                  <strong className="text-white">일반/희귀로 먼저 뽑혀버려 뒷 슬롯에 선조가 떠도 선조로 못 나오는 경우</strong>가 잦습니다.
                  반면 에픽·전설·신화 시작 옵션은 일반/희귀에 방해받지 않아 나중에 뽑아도 훨씬 잘 뜹니다.
                </p>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-1.5">
                <div className="font-bold text-emerald-300 text-xs sm:text-sm">2. 초반 저비용 잠금 + 선조 풀 축소</div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  잠금 개수가 적을 때(10~40 파편) 일반 시작 핵심 옵션을 먼저 선조로 잠가두면, 비용이 비싸지는 후반에 저등급 방해를 뚫고
                  일반 시작 옵션을 노릴 필요가 없어집니다. 선조 후보 풀도 자연스럽게 줄어들어 후반 고등급 옵션 적중률이 올라갑니다.
                </p>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-1.5">
                <div className="font-bold text-cyan-300 text-xs sm:text-sm">3. 일반 풀 고갈 + 밴 시 등급 자동 승격</div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  해당 등급에서 나올 수 있는 옵션이 <strong className="text-white">잠금·밴으로 모두 사라지면(0개)</strong>,
                  게임은 그 등급을 건너뛰고 <strong className="text-cyan-300">자동으로 상위 등급으로 승격</strong>해 추첨합니다.
                  일반 옵션을 선조로 잠그고 안 쓰는 일반 옵션을 밴하면 일반 등급 자체를 막을 수 있습니다.
                </p>
              </div>
            </div>

            <div className="bg-slate-950/60 border border-slate-800/90 rounded-xl p-3.5 space-y-1.5 text-xs">
              <div className="font-bold text-slate-200 mb-1">슬롯별 우선 선조 추천 (일반 시작 옵션 기준)</div>
              <ul className="space-y-1 text-slate-300 list-disc pl-4">
                <li>
                  <strong className="text-blue-400">방어구 (체감 최고 · 일반 3종)</strong>: <span className="text-white">방어 %</span>,{' '}
                  <span className="text-white">체력 재생</span>을 먼저 선조로 잠그고 <span className="text-slate-400">절대 방어</span>를 밴하면{' '}
                  <strong className="text-emerald-300">일반 등급이 완전히 차단</strong>되어 이후 장벽 체력·가시·오브 등을 훨씬 편하게 맞출 수 있습니다.
                </li>
                <li>
                  <strong className="text-rose-400">공격 (일반 5종)</strong>: <span className="text-white">공격 속도</span>,{' '}
                  <span className="text-white">치명타 확률</span>, <span className="text-white">치명타 계수</span> 등 핵심 일반 시작 옵션을 먼저 선조로 확보하고
                  안 쓰는 일반 옵션(공격 범위·대미지/미터)을 밴하는 것이 유리합니다.
                </li>
                <li>
                  <strong className="text-yellow-400">발전기 (일반 7종)</strong>: <span className="text-white">코인/처치 보너스</span> 등 필요한 일반 시작 옵션을
                  먼저 확보하고 안 쓰는 캐시/코인 웨이브류를 밴한 뒤 적 레벨 건너뛰기(에픽 시작)·패키지 확률을 노리면 효율적입니다.
                </li>
                <li>
                  <strong className="text-purple-400">코어 (일반 8종)</strong>: 보유한 궁극기의 일반 시작 옵션 중 필요한 것(
                  <span className="text-white">스포트라이트 보너스</span>, <span className="text-white">블랙홀 크기</span>,{' '}
                  <span className="text-white">연쇄 번개 확률</span> 등)을 먼저 선조로 잠그고 안 쓰는 궁극기 대미지 옵션을 밴한 뒤 쿨다운·수량(전설/에픽 시작)을 맞추세요.
                </li>
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* 상단 필터 및 검색 바 */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-white mr-1">
            <Table2 size={17} className="text-cyan-400" /> 모듈 부옵션 수치표
          </span>
          <button
            type="button"
            onClick={() => setSlotFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
              slotFilter === 'all'
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50'
                : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
            }`}
          >
            전체 ({CANNON_SUB_EFFECTS.length + ARMOR_SUB_EFFECTS.length + GENERATOR_SUB_EFFECTS.length + CORE_SUB_EFFECTS.length})
          </button>
          {SECTIONS.map((sec) => {
            const Icon = sec.icon;
            const active = slotFilter === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setSlotFilter(sec.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  active
                    ? `${sec.bg} ${sec.accent} ${sec.border}`
                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                <Icon size={13} />
                {sec.label} ({sec.items.length})
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setOnlyCommonStart((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
              onlyCommonStart
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
            }`}
            title="일반(Common) 등급이 존재하는 부옵션만 모아보기"
          >
            일반 시작만 보기
          </button>
        </div>

        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="옵션명 검색 (예: 공속, 방어, 쿨다운)"
            className="w-full md:w-64 bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>
      </div>

      {/* 슬롯별 부옵션 표 */}
      {visibleSections.length === 0 ? (
        <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-10 text-center text-sm text-slate-400">
          검색 결과가 없습니다.
        </div>
      ) : (
        visibleSections.map((sec) => {
          const Icon = sec.icon;
          const isBanSlot = sec.id === 'armor' || sec.id === 'core';
          return (
            <div key={sec.id} className="bg-slate-900/70 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Icon size={17} className={sec.accent} />
                  <h3 className={`text-base font-bold ${sec.accent}`}>
                    {sec.label} <span className="text-xs font-normal text-slate-400">({sec.en})</span>
                  </h3>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                    {sec.filteredItems.length}종
                  </span>
                </div>
                <span className="text-xs text-slate-400">{sec.note}</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-300">
                      <th className="py-2.5 px-4 text-left min-w-[210px] bg-slate-950/60">부옵션명</th>
                      {RARITY_COLS.map((col) => (
                        <th key={col.en} className={`py-2.5 px-3 text-center min-w-[82px] font-bold ${col.color} ${col.headerBg}`}>
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {sec.filteredItems.map((item) => {
                      const krName = SUBSTAT_KR_NAME[item.id] || item.name;
                      const startIdx = item.values.findIndex((v) => v !== null);
                      const hasCommon = startIdx === 0;
                      const affectsBan = isBanSlot && (startIdx === 0 || startIdx === 1);
                      return (
                        <tr key={item.id} className="hover:bg-slate-800/40 transition-colors">
                          <td className="py-2 px-4">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-slate-100">{krName}</span>
                              {hasCommon && (
                                <span
                                  className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-950/70 text-emerald-300 border border-emerald-500/40"
                                  title="일반 등급이 존재하는 옵션 — 선조 우선 확보 대상"
                                >
                                  일반 시작
                                </span>
                              )}
                              {affectsBan && (
                                <span
                                  className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-950/70 text-rose-300 border border-rose-500/40"
                                  title="뽑기 예측 시 밴으로 테이블 분기에 영향을 주는 일반/희귀 시작 옵션"
                                >
                                  밴 영향
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">{item.name}</div>
                          </td>
                          {item.values.map((val, idx) => (
                            <td
                              key={idx}
                              className={`py-2 px-3 text-center font-mono ${
                                val === null ? 'text-slate-700' : `${RARITY_COLS[idx].color} font-semibold`
                              }`}
                            >
                              {formatSubstatVal(val, item.unit)}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
