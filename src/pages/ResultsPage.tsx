import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CUBE_OPTION_BY_ID,
  EQUIPMENT_LABEL,
  EQUIPMENT_TYPES,
  RARITY_LABEL,
  getOptionDisplayOrder,
} from '../data/cubeOptions'
import { MOCK_CUBE_RESULTS } from '../data/mockCubeResults'
import type { Rarity } from '../types/cube'

const OPTION_SHORT: Record<number, string> = {
  1: 'HP',
  2: '방어력',
  3: '공격력',
  4: '공퍼',
  5: '마력',
  6: '마퍼',
  7: '크확',
  8: '크뎀',
  9: '공속',
  10: '쿨감',
  11: '기절',
  12: '뎀무',
  13: '무적',
}

type OptionStat = {
  optionId: number
  label: string
  name: string
  count: number
  rate: number
}

function ResultsPage() {
  const [equipment, setEquipment] = useState<string>('ALL')
  const [rarity, setRarity] = useState<string>('ALL')

  const filtered = useMemo(() => {
    return MOCK_CUBE_RESULTS.filter((row) => {
      if (equipment !== 'ALL' && row.equipment_type !== equipment) return false
      if (rarity !== 'ALL' && row.rarity !== rarity) return false
      return true
    })
  }, [equipment, rarity])

  const optionStats = useMemo<OptionStat[]>(() => {
    const total = filtered.length
    const map = new Map<number, number>()

    for (const row of filtered) {
      map.set(row.option_type_id, (map.get(row.option_type_id) ?? 0) + 1)
    }

    return Array.from(map.entries())
      .map(([optionId, count]) => {
        const option = CUBE_OPTION_BY_ID[optionId]
        return {
          optionId,
          label: OPTION_SHORT[optionId] ?? option?.name ?? `옵션 ${optionId}`,
          name: option?.name ?? `옵션 ${optionId}`,
          count,
          rate: total === 0 ? 0 : (count / total) * 100,
        }
      })
      .sort(
        (a, b) =>
          getOptionDisplayOrder(a.optionId) - getOptionDisplayOrder(b.optionId),
      )
  }, [filtered])

  const maxCount = Math.max(1, ...optionStats.map((stat) => stat.count))

  return (
    <div className="page page--results">
      <header className="topbar">
        <Link className="brand-mark" to="/">
          <img src="/cube.png" alt="" width={28} height={28} />
          <span>MapleSquad Cube</span>
        </Link>
        <nav className="topbar__nav" aria-label="주요 메뉴">
          <Link to="/share">바로 시작하기</Link>
          <Link to="/">홈으로</Link>
        </nav>
      </header>

      <main className="results">
        <div className="results__intro">
          <p className="section__eyebrow">Results</p>
          <h1 className="results__title">큐브 등장 결과</h1>
          <p className="results__lead">
            메인 옵션 종류별 등장 확률입니다. 수치는 집계하지 않습니다. 현재는
            미리보기용 샘플 데이터입니다.
          </p>
        </div>

        <div className="results__filters" role="group" aria-label="결과 필터">
          <label className="results__field">
            <span>장비</span>
            <select
              value={equipment}
              onChange={(event) => setEquipment(event.target.value)}
            >
              <option value="ALL">전체</option>
              {EQUIPMENT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {EQUIPMENT_LABEL[type]}
                </option>
              ))}
            </select>
          </label>

          <label className="results__field">
            <span>등급</span>
            <select
              value={rarity}
              onChange={(event) => setRarity(event.target.value)}
            >
              <option value="ALL">전체</option>
              {(['UNIQUE', 'LEGENDARY'] as Rarity[]).map((item) => (
                <option key={item} value={item}>
                  {RARITY_LABEL[item]}
                </option>
              ))}
            </select>
          </label>

          <p className="results__summary">
            표본 <strong>{filtered.length}</strong>줄
          </p>
        </div>

        <section className="results__section" aria-labelledby="option-rate">
          <h2 id="option-rate" className="results__section-title">
            옵션 등장 확률
          </h2>
          <div className="results__table-wrap">
            <table className="results__table">
              <thead>
                <tr>
                  <th scope="col">옵션</th>
                  <th scope="col">등장 횟수</th>
                  <th scope="col">등장확률</th>
                </tr>
              </thead>
              <tbody>
                {optionStats.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="results__empty">
                      조건에 맞는 결과가 없습니다.
                    </td>
                  </tr>
                ) : (
                  optionStats.map((stat) => (
                    <tr key={stat.optionId}>
                      <td>
                        <span className="results__option-name">{stat.label}</span>
                        <span className="results__option-sub">{stat.name}</span>
                      </td>
                      <td>{stat.count}번</td>
                      <td>
                        <div className="results__rate">
                          <span className="results__rate-bar" aria-hidden="true">
                            <span
                              style={{
                                width: `${(stat.count / maxCount) * 100}%`,
                              }}
                            />
                          </span>
                          <span>{stat.rate.toFixed(1)}%</span>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  )
}

export default ResultsPage
