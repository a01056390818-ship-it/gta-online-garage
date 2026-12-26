
'use client';

import { useEffect, useMemo, useState } from 'react';
import type { ChangeEvent } from 'react';
import vehiclesData from '@/data/vehicles.json';

type Availability =
  | 'available'
  | 'removed'
  | 'limited'
  | 'unobtainable'
  | 'unknown';

type VerificationStatus =
  | 'verified'
  | 'partially_verified'
  | 'needs_review';

type Vehicle = {
  id: string;
  name: string;
  nameKo?: string;
  make: string;
  makeKo?: string;
  aliases?: string[];
  category: string;

  // 기본 가격 및 성능
  price: number | null;
  tradePrice?: number | null;
  topSpeedKmh: number | null;

  // HSW 및 특수 성능
  hsw?: boolean | null;
  hswTopSpeedKmh?: number | null;
  hswUpgradePrice?: number | null;
  boost?: boolean | null;
  armor: string;

  // 차량 세부 정보
  subcategory?: string | null;
  vehicleClass?: string | null;
  driveType?: 'AWD' | 'RWD' | 'FWD' | '4WD' | 'Other' | null;
  seats?: number | null;
  specialFeatures?: string[];
  performanceNotes?: string | null;
  lastVerifiedAt?: string | null;

  // 획득 및 검증 정보
  availability: Availability;
  acquisitionMethod: string | null;
  source: string;
  verificationStatus?: VerificationStatus;
  sourceUrl: string | null;

  // 기존 기능
  owned: boolean;
  image: string | null;
  notes?: string;
};

type Persisted = {
  owned: string[];
  planned: string[];
  budgetOverrides: Record<string, number>;
  images: Record<string, string>;
};

type SearchField = {
  label: string;
  value: string;
};

type SearchResult = {
  vehicle: Vehicle;
  matchedFields: string[];
  score: number;
};

const vehicles = vehiclesData as Vehicle[];

const STORAGE_KEY = 'gta-online-garage-v2';

const money = (v: number | null | undefined) =>
  v == null ? '검증 필요' : '$' + v.toLocaleString('en-US');

const availabilityLabel: Record<Availability, string> = {
  available: '상시 판매 확인',
  removed: '판매 중단 확인',
  limited: '기간/조건부 획득',
  unobtainable: '현재 획득 불가 확인',
  unknown: '판매 상태 검증 필요',
};

const verificationLabel: Record<VerificationStatus, string> = {
  verified: '검증 완료',
  partially_verified: '부분 검증',
  needs_review: '검증 필요',
};

const emptyState: Persisted = {
  owned: [],
  planned: [],
  budgetOverrides: {},
  images: {},
};

/* =========================================
   DREAM GARAGE 공통 검색 시스템
========================================= */

// 대소문자, 띄어쓰기, 하이픈, 괄호 등의 차이를 무시한다.
function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/[\s\-_.,'’()]/g, '')
    .trim();
}

// 차량의 검색 가능한 모든 항목
function getSearchFields(vehicle: Vehicle): SearchField[] {
  return [
    { label: '영문 차량명', value: vehicle.name },
    { label: '한글 차량명', value: vehicle.nameKo ?? '' },
    { label: '영문 제조사', value: vehicle.make },
    { label: '한글 제조사', value: vehicle.makeKo ?? '' },
    { label: '차량 유형', value: vehicle.category },
    { label: '세부 차종', value: vehicle.subcategory ?? '' },
    { label: '게임 내 차량 분류', value: vehicle.vehicleClass ?? '' },
    { label: '구동 방식', value: vehicle.driveType ?? '' },
    {
      label: '탑승 인원',
      value: vehicle.seats == null ? '' : String(vehicle.seats),
    },
    {
      label: '특수 기능',
      value: (vehicle.specialFeatures ?? []).join(' '),
    },
    { label: '성능 참고', value: vehicle.performanceNotes ?? '' },
    { label: '차량 ID', value: vehicle.id },
    { label: '별칭', value: (vehicle.aliases ?? []).join(' ') },
    { label: '획득 방법', value: vehicle.acquisitionMethod ?? '' },
    { label: '비고', value: vehicle.notes ?? '' },
  ];
}

// 검색어를 여러 단어로 분리한다.
function getSearchTokens(query: string) {
  return query
    .trim()
    .split(/\s+/)
    .map(normalize)
    .filter(Boolean);
}

// 차량 한 대의 검색 결과 분석
function matchVehicle(
  vehicle: Vehicle,
  query: string,
): SearchResult | null {
  const tokens = getSearchTokens(query);

  if (tokens.length === 0) {
    return {
      vehicle,
      matchedFields: [],
      score: 0,
    };
  }

  const fields = getSearchFields(vehicle).map(field => ({
    label: field.label,
    value: normalize(field.value),
  }));

  const matchedFields = new Set<string>();

  // 모든 검색 단어가 검색 가능한 항목 중 하나 이상에 포함되어야 한다.
  const allMatched = tokens.every(token => {
    const matched = fields.filter(field =>
      field.value.includes(token),
    );

    matched.forEach(field => matchedFields.add(field.label));

    return matched.length > 0;
  });

  if (!allMatched) return null;

  const normalizedName = normalize(vehicle.name);
  const normalizedNameKo = normalize(vehicle.nameKo ?? '');
  const normalizedMake = normalize(vehicle.make);
  const normalizedMakeKo = normalize(vehicle.makeKo ?? '');

  const fullQuery = normalize(query);

  let score = 0;

  // 차량명 일치 우선
  if (normalizedName === fullQuery) score += 100;
  if (normalizedNameKo === fullQuery) score += 100;

  // 차량명으로 시작하는 검색어 우선
  if (normalizedName.startsWith(fullQuery)) score += 70;
  if (normalizedNameKo.startsWith(fullQuery)) score += 70;

  // 제조사 일치
  if (normalizedMake === fullQuery) score += 50;
  if (normalizedMakeKo === fullQuery) score += 50;

  // 검색어 각각의 일치 항목에 따라 점수 부여
  for (const token of tokens) {
    if (normalizedName.includes(token)) score += 20;
    if (normalizedNameKo.includes(token)) score += 20;
    if (normalizedMake.includes(token)) score += 10;
    if (normalizedMakeKo.includes(token)) score += 10;
  }

  return {
    vehicle,
    matchedFields: Array.from(matchedFields),
    score,
  };
}

// 여러 차량을 검색하고 일치도 순으로 정렬한다.
// REAL GARAGE와 DREAM GARAGE에서도 재사용할 수 있는 구조다.
function searchVehicles(
  list: Vehicle[],
  query: string,
): SearchResult[] {
  if (!query.trim()) {
    return list.map(vehicle => ({
      vehicle,
      matchedFields: [],
      score: 0,
    }));
  }

  return list
    .map(vehicle => matchVehicle(vehicle, query))
    .filter((result): result is SearchResult => result !== null)
    .sort((a, b) => b.score - a.score);
}

/* =========================================
   데이터 검증
========================================= */

function getVerificationStatus(
  status?: VerificationStatus,
): VerificationStatus {
  return status ?? 'needs_review';
}

export default function Home() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('전체');
  const [availability, setAvailability] = useState('전체');
  const [verification, setVerification] = useState('전체');

  const [state, setState] = useState<Persisted>(emptyState);
  const [ready, setReady] = useState(false);

  const [selected, setSelected] = useState<Vehicle | null>(null);
  const [imageError, setImageError] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);

      if (raw) {
        const saved = JSON.parse(raw);

        setState({
          owned: Array.isArray(saved.owned) ? saved.owned : [],
          planned: Array.isArray(saved.planned) ? saved.planned : [],
          budgetOverrides:
            saved.budgetOverrides &&
            typeof saved.budgetOverrides === 'object'
              ? saved.budgetOverrides
              : {},
          images:
            saved.images && typeof saved.images === 'object'
              ? saved.images
              : {},
        });
      }
    } catch {
      // 손상된 저장 데이터는 무시
    }

    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
  }, [state, ready]);

  const categories = useMemo(
    () => [
      '전체',
      ...Array.from(new Set(vehicles.map(v => v.category))).sort(),
    ],
    [],
  );

  const verificationCounts = useMemo(() => {
    return {
      verified: vehicles.filter(
        v => getVerificationStatus(v.verificationStatus) === 'verified',
      ).length,
      partially: vehicles.filter(
        v =>
          getVerificationStatus(v.verificationStatus) ===
          'partially_verified',
      ).length,
      review: vehicles.filter(
        v =>
          getVerificationStatus(v.verificationStatus) === 'needs_review',
      ).length,
    };
  }, []);

  // 통합 검색 + 기존 필터
  const filtered = useMemo(() => {
    const searchResults = searchVehicles(vehicles, query);

    return searchResults.filter(({ vehicle: v }) => {
      const categoryMatch =
        category === '전체' || v.category === category;

      const availabilityMatch =
        availability === '전체' ||
        v.availability === availability;

      const verificationMatch =
        verification === '전체' ||
        getVerificationStatus(v.verificationStatus) === verification;

      return (
        categoryMatch &&
        availabilityMatch &&
        verificationMatch
      );
    });
  }, [query, category, availability, verification]);

  const plannedVehicles = useMemo(
    () =>
      vehicles.filter(
        v =>
          state.planned.includes(v.id) &&
          !state.owned.includes(v.id),
      ),
    [state.planned, state.owned],
  );

  const plannedTotal = plannedVehicles.reduce(
    (sum, v) =>
      sum + (state.budgetOverrides[v.id] ?? v.price ?? 0),
    0,
  );

  const missingPriceCount = plannedVehicles.filter(
    v =>
      state.budgetOverrides[v.id] == null &&
      v.price == null,
  ).length;

  const ownedCount = state.owned.length;

  function toggleSet(key: 'owned' | 'planned', id: string) {
    setState(prev => {
      const exists = prev[key].includes(id);

      const next = exists
        ? prev[key].filter(x => x !== id)
        : [...prev[key], id];

      return {
        ...prev,
        [key]: next,
        ...(key === 'owned' && !exists
          ? {
              planned: prev.planned.filter(x => x !== id),
            }
          : {}),
      };
    });
  }

  function updateBudget(id: string, value: string) {
    const n = value.trim() === '' ? undefined : Number(value);

    setState(prev => {
      const next = { ...prev.budgetOverrides };

      if (n == null || !Number.isFinite(n) || n < 0) {
        delete next[id];
      } else {
        next[id] = Math.floor(n);
      }

      return {
        ...prev,
        budgetOverrides: next,
      };
    });
  }

  function uploadImage(
    id: string,
    e: ChangeEvent<HTMLInputElement>,
  ) {
    const input = e.currentTarget;
    const file = input.files?.[0];

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setImageError('이미지 파일만 등록할 수 있습니다.');
      input.value = '';
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setImageError('이미지는 2MB 이하로 등록해 주세요.');
      input.value = '';
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      const data = String(reader.result);

      setState(prev => ({
        ...prev,
        images: {
          ...prev.images,
          [id]: data,
        },
      }));

      setImageError('');
      input.value = '';
    };

    reader.readAsDataURL(file);
  }

  function removeImage(id: string) {
    setState(prev => {
      const images = { ...prev.images };
      delete images[id];

      return {
        ...prev,
        images,
      };
    });
  }

  function resetFilters() {
    setQuery('');
    setCategory('전체');
    setAvailability('전체');
    setVerification('전체');
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand-mark">G</div>

        <div>
          <div className="eyebrow">
            PERSONAL COLLECTION TRACKER
          </div>
          <h1>DREAM GARAGE</h1>
        </div>

        <span className="edition">PC ENHANCED</span>
      </header>

      <section className="hero">
        <div className="hero-main">
          <p className="eyebrow">WELCOME TO YOUR WORLD</p>

          <h2>
            YOUR GARAGE.
            <br />
            <em>YOUR LEGACY.</em>
          </h2>

          <p className="hero-copy">
            나만의 차고를 만들고,
            <br />
            게임 속 여정을 나만의 유산으로 남기세요.
          </p>

          <div className="hero-status">
            <span className="status-dot"></span>
            DREAM GARAGE · PC ENHANCED
          </div>
        </div>

        <div className="stats">
          <div>
            <strong>{vehicles.length}</strong>
            <span>등록 차량</span>
          </div>

          <div>
            <strong>{ownedCount}</strong>
            <span>내 보유 차량</span>
          </div>

          <div>
            <strong>
              {vehicles.length
                ? Math.round((ownedCount / vehicles.length) * 100)
                : 0}
              %
            </strong>
            <span>샘플 기준 수집률</span>
          </div>
        </div>
      </section>

      <section className="summary-grid">
        <div className="summary-card">
          <span>구매 예정</span>
          <b>{plannedVehicles.length}대</b>
          <small>보유 처리 시 구매 목록에서 자동 제외</small>
        </div>

        <div className="summary-card">
          <span>예상 총예산</span>
          <b>{money(plannedTotal)}</b>
          <small>
            {missingPriceCount
              ? `가격 미확인 ${missingPriceCount}대는 합계에서 제외됨`
              : '등록된 구매 예정 차량 가격 합계'}
          </small>
        </div>

        <div className="summary-card">
          <span>저장 상태</span>
          <b>{ready ? '자동 저장 활성' : '불러오는 중'}</b>
          <small>이 브라우저의 로컬 저장공간에 저장</small>
        </div>
      </section>

      <section className="summary-grid verification-summary">
        <div className="summary-card">
          <span>검증 완료</span>
          <b>{verificationCounts.verified}대</b>
          <small>확인된 데이터</small>
        </div>

        <div className="summary-card">
          <span>부분 검증</span>
          <b>{verificationCounts.partially}대</b>
          <small>일부 정보 확인 필요</small>
        </div>

        <div className="summary-card">
          <span>검증 필요</span>
          <b>{verificationCounts.review}대</b>
          <small>추가 확인이 필요한 데이터</small>
        </div>
      </section>

      <section className="toolbar">
        <input
          aria-label="차량 통합 검색"
          placeholder="차량명 · 한글명 · 제조사 · 별칭 · 구동 방식 · 특수 기능 검색..."
          value={query}
          onChange={e => setQuery(e.target.value)}
        />

        <select
          aria-label="차종 필터"
          value={category}
          onChange={e => setCategory(e.target.value)}
        >
          {categories.map(c => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          aria-label="판매 상태 필터"
          value={availability}
          onChange={e => setAvailability(e.target.value)}
        >
          <option value="전체">전체 판매 상태</option>
          <option value="available">상시 판매 확인</option>
          <option value="removed">단종 차량만</option>
          <option value="limited">기간/조건부 획득</option>
          <option value="unobtainable">현재 획득 불가 확인</option>
          <option value="unknown">검증 필요</option>
        </select>

        <select
          aria-label="데이터 검증 필터"
          value={verification}
          onChange={e => setVerification(e.target.value)}
        >
          <option value="전체">전체 검증 상태</option>
          <option value="verified">검증 완료</option>
          <option value="partially_verified">부분 검증</option>
          <option value="needs_review">검증 필요</option>
        </select>

        <button
          type="button"
          className="detail"
          onClick={resetFilters}
        >
          초기화
        </button>
      </section>

      <div className="section-heading">
        <div>
          <p className="eyebrow">VEHICLE INDEX</p>
          <h2>
            차량 도감 <span>{filtered.length}</span>
          </h2>
        </div>

        <p className="hint">
          검증 상태와 판매 상태는 별도로 관리됩니다.
        </p>
      </div>

      <section className="grid">
        {filtered.map(({ vehicle: v, matchedFields }) => {
          const isOwned = state.owned.includes(v.id);
          const isPlanned = state.planned.includes(v.id);
          const image = state.images[v.id] || v.image;
          const status = getVerificationStatus(v.verificationStatus);

          return (
            <article className="vehicle-card" key={v.id}>
              <button
                type="button"
                className="vehicle-art art-button"
                onClick={() => {
                  setSelected(v);
                  setImageError('');
                }}
                aria-label={`${v.name} 상세 보기`}
              >
                {image ? (
                  <img src={image} alt={v.name} />
                ) : (
                  <div className="placeholder">
                    <span>IMAGE NOT REGISTERED</span>
                    <b>◆</b>
                  </div>
                )}

                <div className="art-label">{v.category}</div>
                <div className="art-name">{v.make.toUpperCase()}</div>
              </button>

              <div className="vehicle-info">
                <div className="vehicle-title">
                  <div>
                    <h3>{v.name}</h3>
                    <p>{v.nameKo || v.makeKo || v.make}</p>
                  </div>

                  <button
                    type="button"
                    className={isOwned ? 'owned active' : 'owned'}
                    onClick={() => toggleSet('owned', v.id)}
                  >
                    {isOwned ? '✓ 보유' : '+ 보유 체크'}
                  </button>
                </div>

                {query.trim() && matchedFields.length > 0 && (
                  <div className="search-match">
                    검색 일치 · {matchedFields.join(' / ')}
                  </div>
                )}

                <div className="facts">
                  <div>
                    <span>가격</span>
                    <b>{money(v.price)}</b>
                  </div>

                  <div>
                    <span>최고속도</span>
                    <b>
                      {v.topSpeedKmh == null
                        ? '검증 필요'
                        : `${v.topSpeedKmh} km/h`}
                    </b>
                  </div>
                </div>

                <div className="tags">
                  {v.hsw === true && <i>HSW</i>}
                  {v.boost === true && <i>BOOST</i>}

                  <i>{availabilityLabel[v.availability]}</i>

                  <i className={`verification-tag ${status}`}>
                    {verificationLabel[status]}
                  </i>
                </div>

                <div className="card-actions">
                  <button
                    type="button"
                    className={isPlanned ? 'plan active' : 'plan'}
                    onClick={() => toggleSet('planned', v.id)}
                  >
                    {isPlanned ? '구매 예정 ✓' : '＋ 구매 예정'}
                  </button>

                  <button
                    type="button"
                    className="detail"
                    onClick={() => {
                      setSelected(v);
                      setImageError('');
                    }}
                  >
                    상세 보기 →
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {filtered.length === 0 && (
        <div className="empty">
          <h3>검색 결과가 없습니다.</h3>
          <p>다른 이름이나 별칭으로 검색해 보세요.</p>
          <button
            type="button"
            className="detail"
            onClick={resetFilters}
          >
            검색 초기화
          </button>
        </div>
      )}

      <section className="budget-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">PURCHASE PLANNER</p>
            <h2>
              구매 예정 목록 <span>{plannedVehicles.length}</span>
            </h2>
          </div>

          <strong className="budget-total">
            총 {money(plannedTotal)}
          </strong>
        </div>

        {plannedVehicles.length === 0 ? (
          <p className="empty">
            차량 카드에서 ‘구매 예정’을 눌러 목록에 추가하세요.
          </p>
        ) : (
          <div className="planned-list">
            {plannedVehicles.map(v => (
              <div className="planned-row" key={v.id}>
                <div>
                  <b>{v.name}</b>
                  <small>
                    {v.make} · 기본 가격 {money(v.price)}
                  </small>
                </div>

                <label>
                  예산 직접 입력 <span>$</span>
                  <input
                    aria-label={`${v.name} 예산`}
                    type="number"
                    min="0"
                    placeholder={
                      v.price == null ? '가격 입력' : String(v.price)
                    }
                    value={state.budgetOverrides[v.id] ?? ''}
                    onChange={e => updateBudget(v.id, e.target.value)}
                  />
                </label>

                <button
                  type="button"
                  onClick={() => toggleSet('planned', v.id)}
                >
                  목록에서 제거
                </button>
              </div>
            ))}
          </div>
        )}

        <p className="hint">
          가격이 검증되지 않은 차량은 직접 예산을 입력할 수 있어.
          미입력 차량은 총액에서 제외돼.
        </p>
      </section>

      <footer>
        DREAM GARAGE
        <span>
          비공식 팬 제작 개인 관리 도구 · Rockstar Games와 무관
        </span>
      </footer>

      {selected && (
        <div
          className="modal-backdrop"
          onClick={() => setSelected(null)}
        >
          <section
            className="detail-modal"
            onClick={e => e.stopPropagation()}
          >
            <button
              type="button"
              className="close"
              onClick={() => setSelected(null)}
              aria-label="상세창 닫기"
            >
              ✕
            </button>

            <div className="detail-image">
              {(state.images[selected.id] || selected.image) ? (
                <img
                  src={state.images[selected.id] || selected.image || ''}
                  alt={selected.name}
                />
              ) : (
                <div className="placeholder">
                  <span>IMAGE NOT REGISTERED</span>
                  <b>◆</b>
                </div>
              )}
            </div>

            <p className="eyebrow">
              VEHICLE DETAILS · {selected.category}
            </p>

            <h2>{selected.name}</h2>

            {selected.nameKo && <p>{selected.nameKo}</p>}

            <p className="detail-make">{selected.make}</p>

            <div className="tags detail-status-tags">
              <i className={`verification-tag ${getVerificationStatus(selected.verificationStatus)}`}>
                {verificationLabel[getVerificationStatus(selected.verificationStatus)]}
              </i>
              <i>{availabilityLabel[selected.availability]}</i>
            </div>

            <div className="detail-facts">
              <div>
                <span>구매 가격</span>
                <b>{money(selected.price)}</b>
              </div>

              <div>
                <span>거래 가격</span>
                <b>{money(selected.tradePrice)}</b>
              </div>

              <div>
                <span>최고속도</span>
                <b>
                  {selected.topSpeedKmh == null
                    ? '검증 필요'
                    : `${selected.topSpeedKmh} km/h`}
                </b>
              </div>

              <div>
                <span>HSW</span>
                <b>
                  {selected.hsw == null
                    ? '검증 필요'
                    : selected.hsw ? '지원' : '미지원'}
                </b>
              </div>

              <div>
                <span>HSW 최고속도</span>
                <b>
                  {selected.hswTopSpeedKmh == null
                    ? '검증 필요'
                    : `${selected.hswTopSpeedKmh} km/h`}
                </b>
              </div>

              <div>
                <span>HSW 업그레이드 비용</span>
                <b>{money(selected.hswUpgradePrice)}</b>
              </div>

              <div>
                <span>부스터</span>
                <b>
                  {selected.boost == null
                    ? '검증 필요'
                    : selected.boost ? '지원' : '미지원'}
                </b>
              </div>

              <div>
                <span>방탄/방어</span>
                <b>{selected.armor}</b>
              </div>

              <div>
                <span>판매/획득 상태</span>
                <b>{availabilityLabel[selected.availability]}</b>
              </div>
            </div>

            {/* 새롭게 확장된 차량 세부 정보 */}
            <div className="detail-note">
              <b>차량 세부 정보</b>

              <p>
                세부 차종: {selected.subcategory || '정보 미등록'}
              </p>

              <p>
                게임 내 차량 분류: {selected.vehicleClass || '정보 미등록'}
              </p>

              <p>
                구동 방식: {selected.driveType || '정보 미등록'}
              </p>

              <p>
                탑승 인원: {selected.seats == null ? '정보 미등록' : `${selected.seats}명`}
              </p>

              <b>특수 기능</b>
              {selected.specialFeatures?.length ? (
                <ul>
                  {selected.specialFeatures.map((feature, index) => (
                    <li key={`${selected.id}-feature-${index}`}>
                      {feature}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>정보 미등록</p>
              )}

              <b>성능 참고</b>
              <p>{selected.performanceNotes || '정보 미등록'}</p>

              <b>마지막 검증일</b>
              <p>{selected.lastVerifiedAt || '기록 없음'}</p>
            </div>

            <div className="detail-note">
              <b>획득 방법</b>
              <p>{selected.acquisitionMethod || '검증 필요'}</p>

              <b>정보 검증 상태</b>
              <p>
                {verificationLabel[getVerificationStatus(selected.verificationStatus)]}
              </p>

              <b>출처</b>
              <p>{selected.source || '출처 미등록'}</p>

              {selected.sourceUrl && (
                <p>
                  <a
                    href={selected.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    정보 출처 열기 →
                  </a>
                </p>
              )}

              {selected.notes && (
                <>
                  <b>비고</b>
                  <p>{selected.notes}</p>
                </>
              )}
            </div>

            <div className="image-manager">
              <b>차량 이미지 관리</b>

              <p>
                이미지를 등록하면 이 브라우저에 저장돼.
                파일당 최대 2MB.
              </p>

              <label className="upload">
                이미지 등록/변경
                <input
                  type="file"
                  accept="image/*"
                  onChange={e => uploadImage(selected.id, e)}
                />
              </label>

              {state.images[selected.id] && (
                <button
                  type="button"
                  className="remove-image"
                  onClick={() => removeImage(selected.id)}
                >
                  등록 이미지 삭제
                </button>
              )}

              {imageError && (
                <small className="error">{imageError}</small>
              )}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
