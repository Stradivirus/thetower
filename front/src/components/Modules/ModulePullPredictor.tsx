/**
 * 파일명: thetower/front/src/components/Modules/ModulePullPredictor.tsx
 * 용도: 모듈 탭 내부 '모듈뽑 예측' 탭 진입점 컨테이너
 * 기능: useModulePullPredictor 훅과 5개 하위 UI 섹션을 조합하여 렌더링
 */
import PullPredictorGuide from './PullPredictor/PullPredictorGuide';
import PullSaveLoader from './PullPredictor/PullSaveLoader';
import PullPathFinderSection from './PullPredictor/PullPathFinderSection';
import PullMatrixAndBans from './PullPredictor/PullMatrixAndBans';
import PullDetailTableSection from './PullPredictor/PullDetailTableSection';
import { useModulePullPredictor } from './PullPredictor/useModulePullPredictor';

export default function ModulePullPredictor() {
  const s = useModulePullPredictor();

  return (
    <div className="mt-5 space-y-5 text-slate-200">
      <PullPredictorGuide defaultOpen={!s.save} />

      <PullSaveLoader
        save={s.save}
        isLoading={s.isLoading}
        errorMsg={s.errorMsg}
        driveConfigured={s.driveConfigured}
        ownedGems={s.ownedGems}
        non5Epics={s.non5Epics}
        onLoadFromDrive={() => void s.handleLoadFromDrive()}
        onLocalFile={(f) => void s.handleLocalFile(f)}
      />

      {s.save && s.matrixData && s.detailSim && (
        <>
          <PullPathFinderSection
            pfTarget={s.pfTarget}
            setPfTarget={s.setPfTarget}
            pfChain={s.pfChain}
            setPfChain={s.setPfChain}
            pfMaxSw={s.pfMaxSw}
            setPfMaxSw={s.setPfMaxSw}
            pfUnit={s.pfUnit}
            setPfUnit={s.setPfUnit}
            pfAllowCore={s.pfAllowCore}
            setPfAllowCore={s.setPfAllowCore}
            pfMaxPulls={s.pfMaxPulls}
            setPfMaxPulls={s.setPfMaxPulls}
            non5Epics={s.non5Epics}
            fiveStarEpics={s.fiveStarEpics}
            items={s.pathFinderResult.items}
            ms={s.pathFinderResult.ms}
            selectedPathIdx={s.selectedPathIdx}
            setSelectedPathIdx={s.setSelectedPathIdx}
          />

          <PullMatrixAndBans
            save={s.save}
            matrixData={s.matrixData}
            currentArmorPat={s.currentArmorPat}
            coreMode={s.coreMode}
            armorBans={s.armorBans}
            coreBans={s.coreBans}
            savedCoreCR={s.savedCoreCR}
            onSelectMatrixCell={(armorSample, cmId) => {
              s.setArmorBans(armorSample);
              s.handleSelectCoreMode(cmId);
            }}
            onToggleArmorBan={s.toggleArmorBan}
            onToggleCoreBan={s.toggleCoreBan}
            onSelectCoreMode={s.handleSelectCoreMode}
          />

          <PullDetailTableSection
            save={s.save}
            detailSim={s.detailSim}
            count={s.count}
            setCount={s.setCount}
            search={s.search}
            setSearch={s.setSearch}
            ownedGems={s.ownedGems}
            crafts={s.crafts}
            showAllPulls={s.showAllPulls}
            setShowAllPulls={s.setShowAllPulls}
            onResetToSave={s.handleResetToSave}
            onClearCrafts={() => s.setCrafts(new Map())}
            onToggleCraft={s.toggleCraft}
          />
        </>
      )}
    </div>
  );
}
