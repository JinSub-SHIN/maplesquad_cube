import { Link } from 'react-router-dom'

function HomePage() {
  return (
    <div className="page">
      <header className="topbar">
        <Link className="brand-mark" to="/">
          <img src="/cube.png" alt="" width={28} height={28} />
          <span>MapleSquad Cube</span>
        </Link>
        <nav className="topbar__nav" aria-label="주요 메뉴">
          <a href="#why">왜 필요한가</a>
          <a href="#how">진행 방식</a>
          <Link to="/results">결과 보기</Link>
          <Link className="topbar__start" to="/share">
            바로 시작하기
          </Link>
        </nav>
      </header>

      <main id="top">
        <section className="hero" aria-labelledby="hero-brand">
          <div className="hero__visual" aria-hidden="true">
            <div className="hero__grid" />
            <div className="hero__glow" />
            <div className="cube-stage">
              <div className="cube">
                <span className="cube__face cube__face--front" />
                <span className="cube__face cube__face--back" />
                <span className="cube__face cube__face--right" />
                <span className="cube__face cube__face--left" />
                <span className="cube__face cube__face--top" />
                <span className="cube__face cube__face--bottom" />
              </div>
            </div>
          </div>

          <div className="hero__content">
            <p className="hero__brand" id="hero-brand">
              MapleSquad Cube
            </p>
            <h1 className="hero__title">
              공개되지 않은 큐브 확률,
              <br />
              함께 모아 밝혀냅니다
            </h1>
            <p className="hero__desc">
              화면공유로 AFTER 옵션 종류를 모아, 옵션 등장 확률을 분석하는
              플랫폼입니다.
            </p>
            <div className="hero__actions">
              <a className="btn btn--ghost" href="#how">
                데이터 쌓는 방법 보기
              </a>
              <a className="btn btn--ghost" href="#why">
                플랫폼 소개
              </a>
              <Link className="btn btn--primary" to="/share">
                바로 시작하기
              </Link>
            </div>
          </div>
        </section>

        <section className="section section--why" id="why">
          <p className="section__eyebrow">Why</p>
          <h2 className="section__title">공식 확률이 없는 큐브</h2>
          <p className="section__lead">
            메이플스토리 미니게임 큐브는 확률 공개 대상이 아닙니다. 그래서 혼자 돌린
            경험만으로는 경향을 읽기 어렵습니다. MapleSquad Cube는 여러 유저의
            화면공유 기록을 모아, 실제 결과 기반의 확률 분석을 목표로 합니다.
          </p>
        </section>

        <section className="section section--how" id="how">
          <p className="section__eyebrow">How</p>
          <h2 className="section__title">세 단계로 모이고, 분석됩니다</h2>
          <p className="section__lead">
            공유하고, 모으고, 해석합니다. 복잡한 절차 없이 데이터만 쌓이면 됩니다.
          </p>

          <ol className="flow">
            <li className="flow__item">
              <span className="flow__index">01</span>
              <h3 className="flow__title">화면공유</h3>
              <p className="flow__text">
                큐브를 돌리는 화면을 공유해 결과 데이터를 남깁니다.
              </p>
            </li>
            <li className="flow__item">
              <span className="flow__index">02</span>
              <h3 className="flow__title">데이터 수집</h3>
              <p className="flow__text">
                공유된 결과를 모아 옵션·등급별 표본을 쌓아 올립니다.
              </p>
            </li>
            <li className="flow__item">
              <span className="flow__index">03</span>
              <h3 className="flow__title">확률 분석</h3>
              <p className="flow__text">
                누적 표본으로 출현 비율과 경향을 읽어 공개합니다.
              </p>
            </li>
          </ol>
        </section>

        <section className="section section--cta">
          <h2 className="section__title">기록이 모일수록 더 선명해집니다</h2>
          <p className="section__lead">
            한 번의 공유가 공동 표본이 됩니다. 큐브 확률을 함께 밝혀보세요.
          </p>
          <Link className="btn btn--primary" to="/share">
            바로 시작하기
          </Link>
        </section>
      </main>

      <footer className="footer">
        <p>MapleSquad Cube</p>
        <p>메이플스토리 큐브 결과 기반 확률 분석 플랫폼</p>
      </footer>
    </div>
  )
}

export default HomePage
