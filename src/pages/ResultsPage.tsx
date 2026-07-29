import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CUBE_OPTION_BY_ID,
  EQUIPMENT_LABEL,
  EQUIPMENT_TYPES,
  RARITY_LABEL,
  getOptionDisplayOrder,
} from "../data/cubeOptions";
import { MOCK_CUBE_RESULTS } from "../data/mockCubeResults";
import type { Rarity } from "../types/cube";

type OptionValueStat = {
  key: string;
  optionId: number;
  name: string;
  value: number;
  count: number;
  rate: number;
};

type OptionTotalStat = {
  optionId: number;
  name: string;
  count: number;
  rate: number;
};

function ResultsPage() {
  const [equipment, setEquipment] = useState<string>("ALL");
  const [rarity, setRarity] = useState<string>("ALL");

  const filtered = useMemo(() => {
    return MOCK_CUBE_RESULTS.filter((row) => {
      if (equipment !== "ALL" && row.equipment_type !== equipment) return false;
      if (rarity !== "ALL" && row.rarity !== rarity) return false;
      return true;
    });
  }, [equipment, rarity]);

  const optionStats = useMemo<OptionValueStat[]>(() => {
    const total = filtered.length;
    const map = new Map<
      string,
      { optionId: number; value: number; count: number }
    >();

    for (const row of filtered) {
      const key = `${row.option_type_id}:${row.value}`;
      const current = map.get(key);
      if (current) {
        current.count += 1;
      } else {
        map.set(key, {
          optionId: row.option_type_id,
          value: row.value,
          count: 1,
        });
      }
    }

    return Array.from(map.entries())
      .map(([key, bucket]) => {
        const option = CUBE_OPTION_BY_ID[bucket.optionId];
        return {
          key,
          optionId: bucket.optionId,
          name: option?.name ?? `옵션 ${bucket.optionId}`,
          value: bucket.value,
          count: bucket.count,
          rate: total === 0 ? 0 : (bucket.count / total) * 100,
        };
      })
      .sort(
        (a, b) =>
          getOptionDisplayOrder(a.optionId) -
            getOptionDisplayOrder(b.optionId) || a.value - b.value,
      );
  }, [filtered]);

  const optionTotalStats = useMemo<OptionTotalStat[]>(() => {
    const total = filtered.length;
    const map = new Map<number, number>();

    for (const row of filtered) {
      map.set(row.option_type_id, (map.get(row.option_type_id) ?? 0) + 1);
    }

    return Array.from(map.entries())
      .map(([optionId, count]) => {
        const option = CUBE_OPTION_BY_ID[optionId];
        return {
          optionId,
          name: option?.name ?? `옵션 ${optionId}`,
          count,
          rate: total === 0 ? 0 : (count / total) * 100,
        };
      })
      .sort(
        (a, b) =>
          getOptionDisplayOrder(a.optionId) - getOptionDisplayOrder(b.optionId),
      );
  }, [filtered]);

  const maxCount = Math.max(1, ...optionStats.map((stat) => stat.count));
  const maxTotalCount = Math.max(
    1,
    ...optionTotalStats.map((stat) => stat.count),
  );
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
            수집된 데이터 기준으로 옵션·수치별 등장 비율을 보여줍니다. 현재는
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
              {(["UNIQUE", "LEGENDARY"] as Rarity[]).map((item) => (
                <option key={item} value={item}>
                  {RARITY_LABEL[item]}
                </option>
              ))}
            </select>
          </label>

          <p className="results__summary">
            표본 <strong>{filtered.length}</strong>건
          </p>
        </div>

        <section className="results__section" aria-labelledby="option-rate">
          <h2 id="option-rate" className="results__section-title">
            옵션·수치별 등장 비율
          </h2>
          <div className="results__table-wrap">
            <table className="results__table">
              <thead>
                <tr>
                  <th scope="col">옵션</th>
                  <th scope="col">수치</th>
                  <th scope="col">횟수</th>
                  <th scope="col">등장확률</th>
                </tr>
              </thead>
              <tbody>
                {optionStats.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="results__empty">
                      조건에 맞는 결과가 없습니다.
                    </td>
                  </tr>
                ) : (
                  optionStats.map((stat) => (
                    <tr key={stat.key}>
                      <td>
                        <span className="results__option-name">
                          {stat.name}
                        </span>
                      </td>
                      <td>{stat.value}</td>
                      <td>{stat.count}</td>
                      <td>
                        <div className="results__rate">
                          <span
                            className="results__rate-bar"
                            aria-hidden="true"
                          >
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

        <section className="results__section" aria-labelledby="option-total">
          <h2 id="option-total" className="results__section-title">
            옵션 통합 등장
          </h2>
          <p className="results__section-desc">
            수치는 구분하지 않고, 같은 옵션이 몇 번 나왔는지 합산합니다.
          </p>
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
                {optionTotalStats.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="results__empty">
                      조건에 맞는 결과가 없습니다.
                    </td>
                  </tr>
                ) : (
                  optionTotalStats.map((stat) => (
                    <tr key={stat.optionId}>
                      <td>
                        <span className="results__option-name">
                          {stat.name}
                        </span>
                      </td>
                      <td>{stat.count}번</td>
                      <td>
                        <div className="results__rate">
                          <span
                            className="results__rate-bar"
                            aria-hidden="true"
                          >
                            <span
                              style={{
                                width: `${(stat.count / maxTotalCount) * 100}%`,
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
  );
}

export default ResultsPage;
