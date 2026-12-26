/**
 * 파일명: thetower/front/src/components/Modules/PullPredictor/PullPredictorGuide.tsx
 * 용도: 모듈 뽑기 예측 원리(밴 전환, 공격·발전기 불가 이유, 최단 vs 고정 밴) 안내 카드
 */
import { BookOpen, Info, ShieldAlert, Sparkles, Zap } from 'lucide-react';

interface Props {
  defaultOpen: boolean;
}

export default function PullPredictorGuide({ defaultOpen }: Props) {
  return (
    <details open={defaultOpen} className="group bg-slate-900/70 border border-slate-800 rounded-2xl p-5">
      <summary className="flex items-center justify-between cursor-pointer select-none">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-400">
            <BookOpen size={17} />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              모듈 뽑기 예측 원리 — 왜 밴을 바꾸면 뽑기표가 달라질까? (공격·발전기가 안 되는 이유)
            </h2>
            <p className="text-xs text-slate-400">
              브라우저 내부에서만 세이브 난수(moduleRandom)를 시뮬레이션하며 서버 전송은 없습니다.
            </p>
          </div>
        </div>
        <span className="text-xs text-slate-400 group-open:hidden">펼치기 ▾</span>
        <span className="text-xs text-slate-400 hidden group-open:inline">접기 ▴</span>
      </summary>

      <div className="mt-4 pt-4 border-t border-slate-800/80 space-y-4 text-sm leading-relaxed text-slate-300">
        {/* 원리 */}
        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-2">
          <h3 className="text-sm font-bold text-cyan-300 flex items-center gap-1.5">
            <Info size={15} /> 1. 왜 서브옵션 밴(Ban)을 바꾸면 다음 뽑기표가 바뀌나요?
          </h3>
          <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-300">
            <li>
              The Tower는 모듈을 뽑을 때 <b className="text-white">등급·종류 결정</b>뿐만 아니라, 뽑힌 모듈에 붙는{' '}
              <b className="text-white">초기 서브옵션 추첨</b>에도 <b className="text-purple-300">똑같은 난수 시드(<code>moduleRandom</code>)</b>를 순서대로 소비합니다.
            </li>
            <li>
              기본적으로 1회 뽑기당 <b className="text-white">일반 4스텝</b>(기본2 + 옵1×2),{' '}
              <b className="text-sky-300">희귀 10스텝</b>(기본2 + 옵4×2),{' '}
              <b className="text-purple-300">에픽 14스텝</b>(기본2 + 옵6×2)의 난수를 소모합니다.
            </li>
            <li>
              그런데 특정 등급의 서브옵션 풀을 <b className="text-amber-300">밴(Ban)으로 고갈</b>시키면, 뽑을 옵션이 부족해져 추첨 단계를 건너뛰면서{' '}
              <b className="text-white">난수 소비 스텝이 1~2칸 줄어듭니다</b>(예: 4→3스텝, 10→9·8스텝).
            </li>
            <li>
              난수 포인터가 1~2칸씩 덜 전진하면 <b className="text-emerald-300">그 뒤에 등장하는 모든 에픽 위치와 모듈 종류가 통째로 다른 테이블로 분기</b>됩니다.
            </li>
          </ul>
        </div>

        {/* 4개 슬롯 비교: 왜 방어구·코어만 되고 공격·발전기는 안 되나? */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* 안 되는 슬롯: 공격(대포) & 발전기 */}
          <div className="bg-rose-950/20 border border-rose-500/30 rounded-xl p-4 space-y-2">
            <h3 className="text-sm font-bold text-rose-300 flex items-center gap-1.5">
              <ShieldAlert size={15} /> 2. 공격(대포) · 발전기 밴이 안 되는 이유
            </h3>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-300">
              <li>
                <b className="text-rose-200">공격(대포):</b> 일반 시작 옵션이 <b className="text-white">5종</b>(공속·치확·치계·범위·거뎀), 희귀 시작 옵션이 <b className="text-white">5종</b> ={' '}
                <b className="text-white">일반+희귀 총 10종</b>입니다. 최대 밴 칸 수로 아무리 막아도 남은 옵션이 일반 1개·희귀 4개보다 항상 많아서{' '}
                <b className="text-rose-300">옵션 풀이 절대 고갈되지 않습니다</b> (스텝 항상 4/10 고정).
              </li>
              <li>
                <b className="text-rose-200">발전기:</b> 일반 시작 옵션만 <b className="text-white">7종</b>(캐시 2종·코인 2종·무료 업글 3종)으로 풀이 매우 넓어, 최대 밴 칸 수로는 일반·희귀 옵션 풀을 고갈시킬 수 없습니다 (스텝 항상 4/10 고정).
              </li>
              <li className="text-slate-400">
                ※ <b className="text-slate-200">에픽 이상</b>에서 시작하는 서브옵션을 밴하는 것도 일반·희귀 풀 고갈과 무관하므로 뽑기표에 영향을 주지 않습니다.
              </li>
            </ul>
          </div>

          {/* 되는 슬롯: 방어구 & 코어 */}
          <div className="bg-emerald-950/20 border border-emerald-500/30 rounded-xl p-4 space-y-2">
            <h3 className="text-sm font-bold text-emerald-300 flex items-center gap-1.5">
              <Sparkles size={15} /> 3. 방어구(5패턴) · 코어(3패턴)가 되는 이유
            </h3>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-300">
              <li>
                <b className="text-emerald-200">방어구 (최대 4칸 밴 → 5패턴):</b> 일반 시작 <b className="text-white">3종</b>(체력 재생·방어 %·절대 방어) + 희귀(지뢰) <b className="text-white">3종</b> = <b className="text-white">총 6종</b>뿐입니다.
                일반 3종을 다 막으면 <b className="text-amber-300">일반 4→3스텝</b>, 일반+지뢰 합 3~4개를 막으면 <b className="text-amber-300">희귀 10→9·8스텝</b>으로 줄어 총 5가지 패턴이 생깁니다.
                <span className="text-slate-400"> (지뢰 확률/대미지/반경 중 무엇을 고르든 개수만 같으면 동일!)</span>
              </li>
              <li>
                <b className="text-emerald-200">코어 (최대 7칸 밴 → 3패턴):</b> 일반 시작 <b className="text-white">8종</b> + 희귀 시작 <b className="text-white">1종</b>(유독성 늪 쿨다운) = <b className="text-white">총 9종</b>입니다.
                9종 중 <b className="text-amber-300">6개 밴(희귀 9스텝)</b> 또는 <b className="text-amber-300">7개 밴(희귀 8스텝)</b>을 만들면 코어 희귀 등장 시 테이블이 갈라집니다.
              </li>
            </ul>
          </div>
        </div>

        {/* 최단 경로 vs 고정 밴 비교 */}
        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-2">
          <h3 className="text-sm font-bold text-amber-300 flex items-center gap-1.5">
            <Zap size={15} /> 4. 「최단 경로」 vs 「고정 밴」 — 어떻게 골라 쓰나요?
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
            <div className="p-3 rounded-lg bg-slate-900/70 border border-amber-500/25 space-y-1">
              <div className="font-bold text-amber-200">⚡ 최단 에픽 경로 (중간에 밴 바꿔가며 뽑기)</div>
              <p className="text-slate-300">
                뽑는 도중 지정된 회차에서 방어구·코어 밴을 바꿔가며 <b className="text-white">보석을 최대한 아끼는 방식</b>입니다.
                중간에 밴을 바꾸는 번거로움은 있지만, 가장 적은 뽑기로 목표 에픽에 도달할 수 있습니다.
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-900/70 border border-sky-500/25 space-y-1">
              <div className="font-bold text-sky-200">📋 고정 밴 테이블 (귀찮으니 밴 1번만 맞추고 쭉 뽑기)</div>
              <p className="text-slate-300">
                중간에 밴 바꾸기 귀찮을 때, <b className="text-white">시작 전에 딱 한 번만 밴을 맞춰두고 끝까지 편하게 뽑는 방식</b>입니다.
                최단 경로와 보석 차이가 크지 않다면 고정 밴 「최단」 조합으로 쭉 뽑는 게 실수도 없고 훨씬 편합니다.
              </p>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-400">
          ※ 본 예측 도구는 세이브 파일(<code>playerInfo.dat</code>)의 현재 난수 상태를 브라우저 내부에서만 시뮬레이션하며, 게임 업데이트에 따라 동작이 달라질 수 있습니다.
        </p>
      </div>
    </details>
  );
}
