import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Bitcoin,
  Building2,
  ChevronDown,
  ChevronUp,
  Disc3,
  FileSignature,
  Flame,
  Globe2,
  Lock,
  Music2,
  Plus,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {
  ArkState,
  ShowbizBankAccountMode,
  ShowbizEconomyState,
  ShowbizMarketAsset,
  ShowbizMusicChartBoard,
  ShowbizMusicChartEntry,
  ShowbizPhoneState,
  ShowbizRegionId,
} from '../types/ark';
import {
  formatCompactCountDot,
  parseFormattedMoney,
} from '../utils/currencyFormat';
import {
  addTrackToShowbizChart,
  computeInitialBrandSharePriceUsd,
  computeShowbizNetWorthSummary,
  executeShowbizMarketTrade,
  formatSignedPct,
  formatUsd,
  foundMainShowbizCompany,
  makeCompanyTicker,
  refreshShowbizChartsAndMarket,
} from '../utils/showbizEconomy';
import { useResolvedMediaUrl } from '../hooks/useResolvedMediaUrl';
import { normalizeCharacterKey } from '../utils/characterUtils';
import {
  batchFetchSongCoverUrls,
  isValidItunesCoverUrl,
} from '../utils/showbizArtistProfile';
import { getShowbizMcProfile } from '../utils/showbizPhone';
import { useHorizontalDragScroll } from '../utils/useHorizontalDragScroll';
import { useScrollActiveTabIntoView } from '../utils/useScrollActiveTabIntoView';
import {
  buildRegionMusicChartTop100,
  getShowbizRegionMeta,
  resolveShowbizRegion,
} from '../utils/showbizRegionEngine';
import { syncShowbizEcosystemFull } from '../utils/showbizSyncEngine';
import { CurrencyInput } from './CurrencyInput';
import { VirtualList } from './VirtualList';

export type MarketSubTab = 'billboard' | 'melon' | 'stock' | 'crypto';
type ChartLimitMode = 10 | 25 | 100;

interface ShowbizChartsMarketAppProps {
  state: ArkState;
  phone: ShowbizPhoneState;
  economy: ShowbizEconomyState;
  requestedSubTab?: MarketSubTab | null;
  onClearRequestedSubTab?: () => void;
  onOpenContracts?: () => void;
  onUpdateEconomy: (
    updater: (prev: ShowbizEconomyState) => ShowbizEconomyState,
  ) => void;
  onUpdatePhone?: (
    updater: (prev: ShowbizPhoneState) => ShowbizPhoneState,
  ) => void;
  onBridgeToStory: (storyPrompt: string) => void;
  onShowBanner?: (text: string, type?: 'info' | 'err') => void;
}

const MiniSparkline: React.FC<{ points: number[]; positive: boolean }> = React.memo(({
  points,
  positive,
}) => {
  const safe = points.length >= 2 ? points : [1, 1];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = max - min || 1;
  const w = 64;
  const h = 24;
  const coords = safe
    .map((val, idx) => {
      const x = (idx / (safe.length - 1)) * w;
      const y = h - 3 - ((val - min) / span) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const stroke = positive ? '#34d399' : '#fb7185';
  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      fill="none"
      aria-hidden="true"
      className="shrink-0 overflow-visible"
    >
      <polyline
        points={coords}
        fill="none"
        stroke={stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
});

const ChartTrackCover: React.FC<{
  src?: string;
  title: string;
}> = React.memo(({ src, title }) => {
  const { resolvedUrl } = useResolvedMediaUrl(src, {
    keyHint: `sb_chart_cov_${title.slice(0, 16)}`,
    pageIndex: null,
    kind: 'misc',
    enabled: Boolean(src),
  });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed((prev) => (prev ? false : prev));
  }, [resolvedUrl]);

  if (resolvedUrl && !failed) {
    return (
      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-slate-900 ring-1 ring-white/15">
        <img
          src={resolvedUrl}
          alt={title}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500/35 via-indigo-500/25 to-slate-900 text-sky-200 ring-1 ring-white/10">
      <Disc3 className="h-4.5 w-4.5" />
    </div>
  );
});
ChartTrackCover.displayName = 'ChartTrackCover';

const MusicChartRow: React.FC<{
  entry: ShowbizMusicChartEntry;
  coverSrc?: string;
  onBridge: (entry: ShowbizMusicChartEntry) => void;
}> = React.memo(({ entry, coverSrc, onBridge }) => {
  const delta = entry.prevRank - entry.rank;
  const isUp = delta > 0;
  const isDown = delta < 0;
  return (
    <div
      className={`flex items-center gap-2.5 border-b border-white/[0.05] px-3 py-2 transition-colors hover:bg-white/[0.03] ${
        entry.isStoryArtist ? 'bg-sky-500/[0.06]' : ''
      }`}
    >
      <div className="flex w-9 shrink-0 flex-col items-center justify-center text-center">
        <span
          className={`text-sm font-bold leading-none tabular-nums ${
            entry.rank === 1
              ? 'text-amber-300'
              : entry.rank <= 3
                ? 'text-sky-200'
                : 'text-slate-200'
          }`}
        >
          {entry.rank}
        </span>
        <span
          className={`mt-1 text-[10px] font-semibold tabular-nums ${
            isUp
              ? 'text-emerald-400'
              : isDown
                ? 'text-rose-400'
                : 'text-slate-500'
          }`}
        >
          {isUp ? `▲ ${delta}` : isDown ? `▼ ${Math.abs(delta)}` : '—'}
        </span>
      </div>

      <ChartTrackCover src={coverSrc} title={entry.title} />

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[12.5px] font-bold text-slate-50">
            {entry.title}
          </span>
          {entry.isStoryArtist && (
            <span className="shrink-0 text-[10px] font-bold text-sky-300">
              ★ Trong save
            </span>
          )}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10.5px] text-slate-400">
          <span className="truncate font-medium text-slate-200">
            {entry.artist}
          </span>
          <span>·</span>
          <span className="tabular-nums">{entry.streamsLabel}</span>
          <span>·</span>
          <span className="tabular-nums">Đỉnh #{entry.peakRank}</span>
          <span>·</span>
          <span className="tabular-nums">{entry.weeksOnChart} tuần</span>
        </div>
        {entry.storyNote && (
          <p className="mt-0.5 truncate text-[10px] text-sky-300/90">
            {entry.storyNote}
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={() => onBridge(entry)}
        title="Đưa thứ hạng ca khúc này vào mạch truyện"
        className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-xl bg-white/[0.05] px-2 text-[11px] font-semibold text-slate-200 ring-1 ring-inset ring-white/[0.08] transition-colors hover:bg-emerald-500/20 hover:text-emerald-100 hover:ring-emerald-400/35"
      >
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
      </button>
    </div>
  );
});
MusicChartRow.displayName = 'MusicChartRow';

export const ShowbizChartsMarketApp: React.FC<ShowbizChartsMarketAppProps> = React.memo(({
  state,
  phone,
  economy,
  requestedSubTab,
  onClearRequestedSubTab,
  onOpenContracts,
  onUpdateEconomy,
  onUpdatePhone,
  onBridgeToStory,
  onShowBanner,
}) => {
  const mc = useMemo(
    () => getShowbizMcProfile(state),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      state.player,
      state.companions,
      state.activeCompanionId,
      state.activeStoryCompanionId,
      state.portraitBank?.portraits,
      state.showbizPhone?.customDisplayName,
      state.showbizPhone?.customHandle,
    ],
  );
  const [subTab, setSubTab] = useState<MarketSubTab>(
    requestedSubTab || 'billboard',
  );
  const subTabsRef = useScrollActiveTabIntoView(subTab);
  const subTabsDrag = useHorizontalDragScroll(subTabsRef);
  useEffect(() => {
    if (requestedSubTab) {
      setSubTab(requestedSubTab);
      onClearRequestedSubTab?.();
    }
  }, [requestedSubTab, onClearRequestedSubTab]);

  const [chartLimit, setChartLimit] = useState<ChartLimitMode>(10);
  const [chartQuery, setChartQuery] = useState('');
  /** Cho phép chuyển xem nguồn chart khu vực khác (VD: Melon Hàn Quốc) mà không ghi đè môi trường gốc của nhân vật */
  const [viewedChartRegion, setViewedChartRegion] = useState<
    'default' | ShowbizRegionId
  >('default');

  const activeRegion = useMemo(
    () => resolveShowbizRegion(state, phone),
    [state, phone],
  );
  const regionMeta = useMemo(
    () => getShowbizRegionMeta(activeRegion),
    [activeRegion],
  );

  const effectiveViewedRegion: ShowbizRegionId =
    viewedChartRegion === 'default' ? activeRegion : viewedChartRegion;
  const viewedRegionMeta = useMemo(
    () => getShowbizRegionMeta(effectiveViewedRegion),
    [effectiveViewedRegion],
  );
  const isViewingAlternateRegion =
    subTab === 'melon' && effectiveViewedRegion !== activeRegion;

  // Release track form
  const [releaseOpen, setReleaseOpen] = useState(false);
  const [trackTitle, setTrackTitle] = useState('');
  const [trackArtist, setTrackArtist] = useState(mc.name);
  const [trackNote, setTrackNote] = useState('');

  // Found company & IPO form (only when company not yet founded)
  const defaultCompanyMeta = useMemo(
    () => makeCompanyTicker(mc.name || mc.realName),
    [mc.name, mc.realName],
  );
  const [foundFormOpen, setFoundFormOpen] = useState(false);
  const [companyNameDraft, setCompanyNameDraft] = useState(
    economy.companyName || defaultCompanyMeta.companyName,
  );
  const [companyTickerDraft, setCompanyTickerDraft] = useState(
    economy.companyTicker || defaultCompanyMeta.ticker,
  );
  const [seedCapitalDraft, setSeedCapitalDraft] = useState<number>(0);

  const companyFounded = Boolean(economy.companyFounded);
  const estimatedIpoUsd = useMemo(
    () =>
      computeInitialBrandSharePriceUsd(
        state,
        phone,
        companyNameDraft || economy.companyName || defaultCompanyMeta.companyName,
      ),
    [state, phone, companyNameDraft, economy.companyName, defaultCompanyMeta.companyName],
  );

  // Trade ticket state
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [tradeSide, setTradeSide] = useState<'buy' | 'sell'>('buy');
  const [tradeAccount, setTradeAccount] =
    useState<ShowbizBankAccountMode>('personal');
  const [tradeQtyDraft, setTradeQtyDraft] = useState<string>('10');

  useEffect(() => {
    if (!companyFounded && tradeAccount === 'company') {
      setTradeAccount('personal');
    }
  }, [companyFounded, tradeAccount]);

  const netWorth = useMemo(
    () => computeShowbizNetWorthSummary(economy),
    [economy],
  );

  const holdingsByAssetId = useMemo(() => {
    const map = new Map(economy.holdings.map((h) => [h.assetId, h]));
    return map;
  }, [economy.holdings]);

  const alternateRegionalChart = useMemo(() => {
    if (subTab !== 'melon' || effectiveViewedRegion === activeRegion) {
      return null;
    }
    const baseEntries = buildRegionMusicChartTop100(
      'melon',
      effectiveViewedRegion,
    );
    const cutoffDaily = viewedRegionMeta.spotifyRegional100CutoffDaily;
    // Tuân thủ nghiêm ngặt quy tắc chống ưu tiên: chỉ ghép bài của Main nếu lượng nghe ngày thực tế >= mốc #100 của thị trường đang xem
    const qualifyingMainEntries: Array<{
      entry: ShowbizMusicChartEntry;
      daily: number;
    }> = [];
    for (const rel of phone.musicReleases || []) {
      const daily =
        typeof rel.spotifyDailyStreams === 'number' &&
        rel.spotifyDailyStreams > 0
          ? Math.round(rel.spotifyDailyStreams)
          : Math.round((rel.spotifyStreams || rel.viewsCount || 0) * 0.14);
      if (daily >= cutoffDaily) {
        const streamsLabel =
          effectiveViewedRegion === 'kpop_korea'
            ? `${formatCompactCountDot(Math.round(daily * 0.28))} ULs`
            : `${formatCompactCountDot(daily)}/ngày`;
        qualifyingMainEntries.push({
          daily,
          entry: {
            id: `melon_alt_${effectiveViewedRegion}_mc_${rel.id}`,
            board: 'melon',
            rank: 100,
            prevRank: 100,
            peakRank: 100,
            weeksOnChart: Math.max(
              1,
              Math.ceil((Date.now() - rel.createdAt) / (7 * 86_400_000)),
            ),
            title: rel.title,
            artist: rel.artistName,
            isStoryArtist: true,
            streamsLabel,
            trendScore: Math.min(99, Math.max(40, Math.round(52 + daily / (cutoffDaily * 0.12)))),
            storyNote: `Đủ ngưỡng stream thực tế để góp mặt trên ${viewedRegionMeta.regionalChartTitle}`,
          },
        });
      }
    }

    if (qualifyingMainEntries.length === 0) {
      return baseEntries;
    }

    const combined = [
      ...baseEntries.map((e, idx) => ({
        entry: e,
        score: e.trendScore || 100 - idx,
      })),
      ...qualifyingMainEntries.map((q) => ({
        entry: q.entry,
        score: q.entry.trendScore,
      })),
    ];
    combined.sort((a, b) => b.score - a.score);
    return combined.slice(0, 100).map((item, idx) => ({
      ...item.entry,
      rank: idx + 1,
      peakRank: Math.min(item.entry.peakRank || idx + 1, idx + 1),
    }));
  }, [
    subTab,
    effectiveViewedRegion,
    activeRegion,
    viewedRegionMeta.spotifyRegional100CutoffDaily,
    viewedRegionMeta.regionalChartTitle,
    phone.musicReleases,
  ]);

  const activeChartEntries: ShowbizMusicChartEntry[] = useMemo(() => {
    if (subTab === 'billboard') return economy.billboard;
    if (subTab === 'melon') {
      return alternateRegionalChart || economy.melon;
    }
    return [];
  }, [subTab, economy.billboard, economy.melon, alternateRegionalChart]);

  const filteredChartEntries = useMemo(() => {
    const q = chartQuery.trim().toLowerCase();
    if (!q) return activeChartEntries;
    return activeChartEntries.filter((e) =>
      `${e.title} ${e.artist} ${e.rank}`.toLowerCase().includes(q),
    );
  }, [activeChartEntries, chartQuery]);

  const visibleChartEntries = useMemo(() => {
    if (chartQuery.trim()) return filteredChartEntries;
    return filteredChartEntries.slice(0, chartLimit);
  }, [filteredChartEntries, chartLimit, chartQuery]);

  const mainChartEntry = useMemo(() => {
    const mcLower = mc.name.toLowerCase();
    const mcRealLower = mc.realName.toLowerCase();
    return (
      activeChartEntries.find((e) => {
        const a = e.artist.toLowerCase();
        return (
          (mcLower.length >= 2 && a.includes(mcLower)) ||
          (mcRealLower.length >= 2 && a.includes(mcRealLower))
        );
      }) || null
    );
  }, [activeChartEntries, mc.name, mc.realName]);

  const filteredAssets: ShowbizMarketAsset[] = useMemo(() => {
    if (subTab === 'stock') {
      return economy.marketAssets.filter((a) => a.kind === 'stock');
    }
    if (subTab === 'crypto') {
      return economy.marketAssets.filter((a) => a.kind === 'crypto');
    }
    return [];
  }, [economy.marketAssets, subTab]);

  const handleRefresh = () => {
    const scope =
      subTab === 'billboard' || subTab === 'melon' ? 'charts' : 'market';

    const carryCovers = (
      prevList: ShowbizMusicChartEntry[],
      nextList: ShowbizMusicChartEntry[],
    ) => {
      const bySig = new Map<string, string>();
      for (const item of prevList) {
        if (isValidItunesCoverUrl(item.coverUrl)) {
          bySig.set(
            `${normalizeCharacterKey(item.title)}::${normalizeCharacterKey(item.artist)}`,
            item.coverUrl.trim(),
          );
        }
      }
      return nextList.map((item) => {
        if (isValidItunesCoverUrl(item.coverUrl)) return item;
        const sig = `${normalizeCharacterKey(item.title)}::${normalizeCharacterKey(item.artist)}`;
        const kept = bySig.get(sig);
        if (kept) return { ...item, coverUrl: kept };
        if (item.coverUrl) {
          const { coverUrl: _drop, ...rest } = item;
          return rest;
        }
        return item;
      });
    };

    let syncSummary = '';
    if (scope === 'charts' && onUpdatePhone) {
      onUpdatePhone((prevPhone) => {
        const prevEco = prevPhone.economy || economy;
        const refreshed = refreshShowbizChartsAndMarket(state, prevPhone, 'charts');
        const ecoWithCovers: ShowbizEconomyState = {
          ...refreshed,
          billboard: carryCovers(prevEco.billboard || [], refreshed.billboard || []),
          melon: carryCovers(prevEco.melon || [], refreshed.melon || []),
        };
        const synced = syncShowbizEcosystemFull(
          state,
          { ...prevPhone, economy: ecoWithCovers },
          { refreshCharts: false, reason: 'charts_refresh' },
        );
        syncSummary = synced.summary;
        return synced.nextPhone;
      });
    } else {
      onUpdateEconomy((prev) => {
        const refreshed = refreshShowbizChartsAndMarket(state, phone, scope);
        if (scope !== 'charts') return refreshed;
        return {
          ...refreshed,
          billboard: carryCovers(prev.billboard || [], refreshed.billboard || []),
          melon: carryCovers(prev.melon || [], refreshed.melon || []),
        };
      });
    }

    if (scope === 'charts') {
      // Force re-scan of all chart entries lacking a valid iTunes coverUrl
      fetchedChartCoverIdsRef.current.clear();
      forceRetryCoversRef.current = true;
      setMcItunesMissedIds((prev) => (prev.size > 0 ? new Set() : prev));
      setAltPreviewCovers((prev) => {
        const cleaned: Record<string, string> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (isValidItunesCoverUrl(v)) cleaned[k] = v;
        }
        return cleaned;
      });
      setCoverRefreshNonce((n) => n + 1);
    }

    onShowBanner?.(
      scope === 'charts'
        ? syncSummary
          ? `Đã đồng bộ BXH & toàn bộ hệ sinh thái: ${syncSummary}`
          : 'Đã làm mới BXH âm nhạc & đang quét lại ảnh bìa iTunes.'
        : 'Đã cập nhật bảng giá Chứng khoán & Coin theo nhịp thị trường.',
      'info',
    );
  };

  const handleAddTrack = () => {
    const board: ShowbizMusicChartBoard =
      subTab === 'melon' ? 'melon' : 'billboard';
    const title = trackTitle.trim();
    const artist = (trackArtist.trim() || mc.name).trim();
    if (!title) {
      onShowBanner?.('Hãy nhập tên ca khúc muốn đưa lên BXH.', 'err');
      return;
    }
    let syncNote = '';
    if (onUpdatePhone) {
      onUpdatePhone((prevPhone) => {
        const prevEco = prevPhone.economy || economy;
        const withTrackEco = addTrackToShowbizChart(prevEco, {
          board,
          title,
          artist,
          storyNote: trackNote.trim() || undefined,
        });
        const synced = syncShowbizEcosystemFull(
          state,
          { ...prevPhone, economy: withTrackEco },
          { refreshCharts: false, reason: 'chart_add_track' },
        );
        syncNote = synced.deltaRoyaltyUsd >= 1 ? ` · ${synced.summary}` : '';
        return synced.nextPhone;
      });
    } else {
      onUpdateEconomy((prev) =>
        addTrackToShowbizChart(prev, {
          board,
          title,
          artist,
          storyNote: trackNote.trim() || undefined,
        }),
      );
    }
    setTrackTitle('');
    setTrackNote('');
    setReleaseOpen(false);
    onShowBanner?.(
      `Đã đưa "${title}" (${artist}) lên ${board === 'billboard' ? 'Billboard Hot 100' : regionMeta.regionalChartTitle}${syncNote}.`,
      'info',
    );
  };

  const handleSelectAsset = (asset: ShowbizMarketAsset) => {
    if (selectedAssetId === asset.id) {
      setSelectedAssetId(null);
      return;
    }
    setSelectedAssetId(asset.id);
    setTradeSide('buy');
    const defaultQty =
      asset.priceUsd >= 10000
        ? '0.1'
        : asset.priceUsd >= 500
          ? '2'
          : asset.priceUsd >= 50
            ? '10'
            : '50';
    setTradeQtyDraft(defaultQty);
  };

  const handleFoundCompany = () => {
    const res = foundMainShowbizCompany(state, phone, economy, {
      companyName: companyNameDraft || defaultCompanyMeta.companyName,
      ticker: companyTickerDraft || defaultCompanyMeta.ticker,
      seedCapitalFromPersonalUsd: seedCapitalDraft > 0 ? seedCapitalDraft : 0,
      source: 'manual',
    });
    if (!res.ok) {
      onShowBanner?.(res.error, 'err');
      return;
    }
    onUpdateEconomy(() => res.nextEconomy);
    setFoundFormOpen(false);
    setSeedCapitalDraft(0);
    setSelectedAssetId(res.stock.id);
    onShowBanner?.(
      `Đã thành lập ${res.nextEconomy.companyName} và niêm yết ${res.stock.symbol} ở giá khởi điểm ${formatUsd(res.stock.priceUsd)}.`,
      'info',
    );
  };

  const handleExecuteTrade = (asset: ShowbizMarketAsset) => {
    const effectiveAccount: ShowbizBankAccountMode =
      tradeAccount === 'company' && !companyFounded ? 'personal' : tradeAccount;
    const qty = parseFormattedMoney(tradeQtyDraft);
    const res = executeShowbizMarketTrade(economy, {
      assetId: asset.id,
      side: tradeSide,
      quantity: qty,
      account: effectiveAccount,
    });
    if (!res.ok) {
      onShowBanner?.(res.error, 'err');
      return;
    }
    onUpdateEconomy(() => res.nextEconomy);
    onShowBanner?.(res.message, 'info');
  };

  const handleBridgeChartEntry = useCallback(
    (entry: ShowbizMusicChartEntry) => {
      const boardName =
        entry.board === 'billboard'
          ? `Billboard Hot 100 (${regionMeta.shortLabel})`
          : `${viewedRegionMeta.regionalChartTitle} (${viewedRegionMeta.shortLabel})`;
      onBridgeToStory(
        `[Cập nhật từ Điện thoại Showbiz — ${boardName}]\nCa khúc "${entry.title}" của ${entry.artist} hiện đang giữ hạng #${entry.rank} (${entry.streamsLabel}, đỉnh #${entry.peakRank}). ${entry.storyNote ? `Ghi nhận: ${entry.storyNote}. ` : ''}Hãy đưa diễn biến bảng xếp hạng này vào mạch truyện hiện tại một cách tự nhiên.`,
      );
    },
    [
      onBridgeToStory,
      regionMeta.shortLabel,
      viewedRegionMeta.regionalChartTitle,
      viewedRegionMeta.shortLabel,
    ],
  );

  const [altPreviewCovers, setAltPreviewCovers] = useState<Record<string, string>>({});
  const altPreviewCoversRef = useRef(altPreviewCovers);
  altPreviewCoversRef.current = altPreviewCovers;
  const fetchedChartCoverIdsRef = useRef<Set<string>>(new Set());
  const forceRetryCoversRef = useRef<boolean>(false);
  const [coverRefreshNonce, setCoverRefreshNonce] = useState<number>(0);
  const [mcItunesMissedIds, setMcItunesMissedIds] = useState<Set<string>>(
    () => new Set(),
  );

  const mcNameKeys = useMemo(() => {
    const set = new Set<string>();
    const n1 = normalizeCharacterKey(mc.name);
    const n2 = normalizeCharacterKey(mc.realName);
    if (n1.length >= 2) set.add(n1);
    if (n2.length >= 2) set.add(n2);
    return set;
  }, [mc.name, mc.realName]);

  const mcReleaseTitleKeys = useMemo(() => {
    const set = new Set<string>();
    for (const rel of phone.musicReleases || []) {
      const rk = normalizeCharacterKey(rel.title);
      if (rk) set.add(rk);
      for (const tr of rel.tracks || []) {
        const tk = normalizeCharacterKey(tr.title);
        if (tk) set.add(tk);
      }
    }
    return set;
  }, [phone.musicReleases]);

  const mcReleaseCoverByTitle = useMemo(() => {
    const map = new Map<string, string>();
    for (const rel of phone.musicReleases || []) {
      const cov = (rel.coverAvatarData || '').trim();
      if (!cov) continue;
      const rk = normalizeCharacterKey(rel.title);
      if (rk && !map.has(rk)) map.set(rk, cov);
      for (const tr of rel.tracks || []) {
        const tk = normalizeCharacterKey(tr.title);
        if (tk && !map.has(tk)) map.set(tk, cov);
      }
    }
    return map;
  }, [phone.musicReleases]);

  const mcFallbackCover = useMemo(
    () => (phone.customMcAvatarData || '').trim() || mc.avatarData || undefined,
    [phone.customMcAvatarData, mc.avatarData],
  );

  // Strictly identifies tracks actually authored/released by Main (never other "Trong save" / NPC / celebrity artists)
  const isEntryOwnedByMain = useCallback(
    (entry: ShowbizMusicChartEntry): boolean => {
      if (mcNameKeys.size === 0) return false;
      const artistFullKey = normalizeCharacterKey(entry.artist);
      if (mcNameKeys.has(artistFullKey)) return true;
      const artistParts = entry.artist
        .split(/\s*(?:&|feat\.?|ft\.?|x|,|\+)\s*/i)
        .map((part) => normalizeCharacterKey(part))
        .filter((k) => k.length >= 2);
      if (artistParts.some((k) => mcNameKeys.has(k))) return true;
      const titleKey = normalizeCharacterKey(entry.title);
      if (
        entry.isStoryArtist &&
        titleKey &&
        mcReleaseTitleKeys.has(titleKey) &&
        artistParts.some((k) =>
          Array.from(mcNameKeys).some((mk) => k.includes(mk) || mk.includes(k)),
        )
      ) {
        return true;
      }
      return false;
    },
    [mcNameKeys, mcReleaseTitleKeys],
  );

  const resolveEntryCover = useCallback(
    (entry: ShowbizMusicChartEntry): string | undefined => {
      // 1. Always prioritize valid iTunes coverUrl first
      if (isValidItunesCoverUrl(entry.coverUrl)) return entry.coverUrl;
      const altCover = altPreviewCovers[entry.id];
      if (isValidItunesCoverUrl(altCover)) return altCover;

      // 2. Never assign Main's avatar/cover to other artists (even if tagged isStoryArtist / "Trong save")
      if (!isEntryOwnedByMain(entry)) {
        return undefined;
      }

      // 3. Only use Main's release art / avatar for Main's own authored songs AFTER iTunes returned no match
      if (mcItunesMissedIds.has(entry.id)) {
        return (
          mcReleaseCoverByTitle.get(normalizeCharacterKey(entry.title)) ||
          mcFallbackCover
        );
      }
      return undefined;
    },
    [
      altPreviewCovers,
      isEntryOwnedByMain,
      mcItunesMissedIds,
      mcReleaseCoverByTitle,
      mcFallbackCover,
    ],
  );

  // Source 2: Auto-fetch iTunes single/album covers sequentially (3 songs/wave, 150ms delay) for ALL rows lacking valid iTunes coverUrl
  useEffect(() => {
    if (subTab !== 'billboard' && subTab !== 'melon') return;
    const board: ShowbizMusicChartBoard = subTab;
    const forceRetry = forceRetryCoversRef.current;
    forceRetryCoversRef.current = false;

    const missing = visibleChartEntries
      .filter((e) => {
        if (
          isValidItunesCoverUrl(e.coverUrl) ||
          isValidItunesCoverUrl(altPreviewCoversRef.current[e.id])
        ) {
          return false;
        }
        return forceRetry || !fetchedChartCoverIdsRef.current.has(e.id);
      })
      .slice(0, forceRetry ? 60 : 36);
    if (missing.length === 0) return;

    const sigById = new Map<string, string>();
    for (const m of missing) {
      sigById.set(
        m.id,
        `${normalizeCharacterKey(m.title)}::${normalizeCharacterKey(m.artist)}`,
      );
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      for (const m of missing) {
        fetchedChartCoverIdsRef.current.add(m.id);
      }
      void batchFetchSongCoverUrls(
        missing.map((m) => ({
          id: m.id,
          title: m.title,
          artist: m.artist,
          strictArtistMatch: isEntryOwnedByMain(m),
        })),
        {
          maxCount: forceRetry ? 60 : 36,
          batchSize: 3,
          delayMs: 150,
          forceRetryMisses: forceRetry,
          shouldStop: () => cancelled,
          onChunkFound: (chunkMap) => {
            if (cancelled) return;
            if (isViewingAlternateRegion) {
              setAltPreviewCovers((prev) => ({ ...prev, ...chunkMap }));
              return;
            }
            const chunkBySig = new Map<string, string>();
            for (const [id, url] of Object.entries(chunkMap)) {
              const sig = sigById.get(id);
              if (sig) chunkBySig.set(sig, url);
            }
            onUpdateEconomy((prev) => {
              const list = prev[board] || [];
              let changed = false;
              const nextList = list.map((item) => {
                const sig = `${normalizeCharacterKey(item.title)}::${normalizeCharacterKey(item.artist)}`;
                const url = chunkMap[item.id] || chunkBySig.get(sig);
                if (!url || item.coverUrl === url) return item;
                changed = true;
                return { ...item, coverUrl: url };
              });
              if (!changed) return prev;
              return { ...prev, [board]: nextList };
            });
          },
        },
      ).then((foundMap) => {
        if (cancelled) return;
        const missedMainIds = missing
          .filter((m) => isEntryOwnedByMain(m) && !foundMap[m.id])
          .map((m) => m.id);
        if (missedMainIds.length > 0) {
          setMcItunesMissedIds((prev) => {
            let added = false;
            const next = new Set(prev);
            for (const id of missedMainIds) {
              if (!next.has(id)) {
                next.add(id);
                added = true;
              }
            }
            return added ? next : prev;
          });
        }
      });
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    subTab,
    visibleChartEntries,
    isViewingAlternateRegion,
    isEntryOwnedByMain,
    onUpdateEconomy,
    coverRefreshNonce,
  ]);

  const getChartItemKey = useCallback(
    (item: ShowbizMusicChartEntry) => item.id,
    [],
  );
  const estimateChartRowHeight = useCallback(() => 66, []);
  const renderChartRow = useCallback(
    (item: ShowbizMusicChartEntry) => (
      <MusicChartRow
        entry={item}
        coverSrc={resolveEntryCover(item)}
        onBridge={handleBridgeChartEntry}
      />
    ),
    [handleBridgeChartEntry, resolveEntryCover],
  );

  const handleBridgeAsset = (asset: ShowbizMarketAsset) => {
    const holding = holdingsByAssetId.get(asset.id);
    const holdingNote = holding
      ? ` Hiện đang nắm giữ ${holding.quantity} ${asset.symbol} (giá trị khoảng ${formatUsd(holding.quantity * asset.priceUsd)}).`
      : '';
    onBridgeToStory(
      `[Cập nhật từ Điện thoại Showbiz — Thị trường ${asset.kind === 'crypto' ? 'Coin' : 'Chứng khoán'}]\nMã ${asset.symbol} (${asset.name}) đang giao dịch ở mức ${formatUsd(asset.priceUsd)} (${formatSignedPct(asset.changePct)}).${holdingNote} ${asset.storyDriver ? `Bối cảnh: ${asset.storyDriver}. ` : ''}Hãy lồng ghép thông tin thị trường này vào nhịp truyện nếu phù hợp.`,
    );
  };

  const isChartsTab = subTab === 'billboard' || subTab === 'melon';

  return (
    <div className="space-y-2.5">
      {/* Header & Refresh */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#101829]/95 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <BarChart3 className="h-4 w-4 shrink-0 text-emerald-300" />
              <h3 className="truncate text-[13px] font-bold text-slate-50">
                BXH Âm nhạc &amp; Thị trường
              </h3>
            </div>
            <p className="mt-0.5 truncate text-[10.5px] text-slate-400">
              {isChartsTab
                ? economy.lastChartSummary ||
                  'Thứ hạng phản ứng theo sức nóng nghệ sĩ & diễn biến truyện.'
                : economy.lastMarketSummary ||
                  'Giá cổ phiếu giải trí & Coin đồng bộ theo nhịp cốt truyện.'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {isChartsTab && (
              <button
                type="button"
                onClick={() => {
                  setTrackArtist(mc.name);
                  setReleaseOpen((v) => !v);
                }}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-fuchsia-500/18 px-2.5 text-[11.5px] font-semibold text-fuchsia-100 ring-1 ring-inset ring-fuchsia-400/35 transition-colors hover:bg-fuchsia-500/28 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span>Ra mắt bài</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-emerald-500/18 px-2.5 text-[11.5px] font-semibold text-emerald-100 ring-1 ring-inset ring-emerald-400/35 transition-colors hover:bg-emerald-500/28 whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5 shrink-0" />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {/* Sub-tab Segmented Control */}
        <div
          {...subTabsDrag}
          className="mobile-h-tabs mt-2 flex items-center gap-1 overflow-x-auto flex-nowrap whitespace-nowrap touch-pan-x scrollbar-none rounded-xl bg-[#090f1d] p-1 ring-1 ring-inset ring-white/[0.06]"
        >
          {(
            [
              { id: 'billboard', label: 'Billboard', icon: Flame },
              {
                id: 'melon',
                label:
                  effectiveViewedRegion === 'kpop_korea'
                    ? 'Melon 100'
                    : effectiveViewedRegion === 'vpop_vietnam'
                      ? 'V-Pop 100'
                      : effectiveViewedRegion === 'jpop_japan'
                        ? 'Japan 100'
                        : effectiveViewedRegion === 'uk_europe'
                          ? 'UK 100'
                          : 'Top Khu vực',
                icon: Music2,
              },
              { id: 'stock', label: 'Cổ phiếu', icon: TrendingUp },
              { id: 'crypto', label: 'Coin', icon: Bitcoin },
            ] as const
          ).map((t) => {
            const active = subTab === t.id;
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                data-active={active ? 'true' : undefined}
                onClick={() => setSubTab(t.id)}
                className={`flex min-h-[36px] flex-none sm:flex-1 shrink-0 items-center justify-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-sky-500/22 text-sky-100 ring-1 ring-inset ring-sky-400/40'
                    : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* MUSIC CHARTS VIEW */}
      {isChartsTab && (
        <div className="space-y-2.5">
          {releaseOpen && (
            <div className="space-y-2.5 rounded-2xl border border-fuchsia-400/25 bg-[#12192c] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-100">
                  Đưa ca khúc mới lên{' '}
                  {subTab === 'billboard'
                    ? 'Billboard Hot 100'
                    : regionMeta.regionalChartTitle}
                </span>
                <button
                  type="button"
                  onClick={() => setReleaseOpen(false)}
                  className="text-[11px] font-medium text-slate-400 hover:text-slate-200"
                >
                  Đóng
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={trackTitle}
                  onChange={(e) => setTrackTitle(e.target.value)}
                  placeholder="Tên ca khúc (VD: Midnight Encore)"
                  className="min-h-[40px] w-full rounded-xl bg-[#0a1020] px-3 text-xs text-slate-100 placeholder:text-slate-500 ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-fuchsia-400/50"
                />
                <input
                  type="text"
                  value={trackArtist}
                  onChange={(e) => setTrackArtist(e.target.value)}
                  placeholder="Nghệ sĩ thể hiện"
                  className="min-h-[40px] w-full rounded-xl bg-[#0a1020] px-3 text-xs text-slate-100 placeholder:text-slate-500 ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-fuchsia-400/50"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={trackNote}
                  onChange={(e) => setTrackNote(e.target.value)}
                  placeholder="Ghi chú hiệu ứng (VD: Debut #1 sau đêm concert...)"
                  className="min-h-[40px] min-w-0 flex-1 rounded-xl bg-[#0a1020] px-3 text-xs text-slate-100 placeholder:text-slate-500 ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-fuchsia-400/50"
                />
                <button
                  type="button"
                  onClick={handleAddTrack}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-fuchsia-500/28 px-4 text-xs font-semibold text-fuchsia-50 ring-1 ring-inset ring-fuchsia-400/45 hover:bg-fuchsia-500/38 whitespace-nowrap"
                >
                  <Disc3 className="h-3.5 w-3.5 shrink-0" />
                  <span>Phát hành</span>
                </button>
              </div>
            </div>
          )}

          {/* Anti-privilege & Region / Chart Source Switcher + Search & Collapse/Expand */}
          <div className="space-y-2 rounded-2xl border border-white/[0.08] bg-[#101829]/95 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-sky-200">
                <Globe2 className="h-3.5 w-3.5 text-sky-300" />
                <span>
                  {isViewingAlternateRegion
                    ? `Đang xem: ${viewedRegionMeta.shortLabel} (Mặc định: ${regionMeta.shortLabel})`
                    : `Thị trường mặc định: ${regionMeta.shortLabel}`}
                </span>
              </span>
              <span
                className={`rounded-lg px-2 py-0.5 text-[10.5px] font-bold tabular-nums ${
                  mainChartEntry
                    ? 'bg-emerald-500/18 text-emerald-200 ring-1 ring-emerald-400/35'
                    : 'bg-white/[0.05] text-slate-300 ring-1 ring-white/[0.08]'
                }`}
              >
                {mainChartEntry
                  ? `${mc.name}: #${mainChartEntry.rank}/100`
                  : `${mc.name}: Ngoài Top 100`}
              </span>
            </div>

            {/* Chart Source / Region Switcher (Default / Melon Korea / US West / Global / UK / V-Pop / J-Pop) */}
            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#090f1d] p-1 ring-1 ring-inset ring-white/[0.06]">
              <span className="px-1.5 text-[10px] font-semibold text-slate-400">
                Nguồn chart:
              </span>
              {(
                [
                  {
                    id: 'default' as const,
                    label: `Mặc định (${regionMeta.shortLabel})`,
                  },
                  { id: 'kpop_korea' as const, label: 'Melon · Hàn Quốc' },
                  { id: 'us_west_global' as const, label: 'US West · Apple' },
                  { id: 'global_international' as const, label: 'Global' },
                  { id: 'uk_europe' as const, label: 'UK 100' },
                  { id: 'vpop_vietnam' as const, label: 'V-Pop' },
                  { id: 'jpop_japan' as const, label: 'Japan 100' },
                ] as const
              )
                .filter(
                  (opt) => opt.id === 'default' || opt.id !== activeRegion,
                )
                .map((opt) => {
                  const isActive =
                    opt.id === 'default'
                      ? viewedChartRegion === 'default' ||
                        effectiveViewedRegion === activeRegion
                      : subTab === 'melon' && viewedChartRegion === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        if (opt.id === 'default') {
                          setViewedChartRegion('default');
                        } else {
                          setViewedChartRegion(opt.id);
                          if (subTab !== 'melon') {
                            setSubTab('melon');
                          }
                        }
                      }}
                      className={`min-h-[26px] rounded-lg px-2 text-[10px] font-semibold transition-colors whitespace-nowrap ${
                        isActive
                          ? opt.id === 'kpop_korea'
                            ? 'bg-emerald-500/25 text-emerald-100 ring-1 ring-inset ring-emerald-400/45'
                            : 'bg-sky-500/25 text-sky-100 ring-1 ring-inset ring-sky-400/40'
                          : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative min-w-[140px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={chartQuery}
                  onChange={(e) => setChartQuery(e.target.value)}
                  placeholder="Tìm ca khúc, nghệ sĩ, hạng..."
                  className="min-h-[34px] w-full rounded-xl bg-[#090f1d] pr-2.5 pl-8 text-[11.5px] text-slate-100 placeholder:text-slate-500 ring-1 ring-inset ring-white/[0.09] focus:outline-none focus:ring-sky-400/45"
                />
              </div>
              <div className="inline-flex rounded-xl bg-[#090f1d] p-0.5 ring-1 ring-inset ring-white/[0.08]">
                {([10, 25, 100] as const).map((lim) => (
                  <button
                    key={lim}
                    type="button"
                    onClick={() => setChartLimit(lim)}
                    className={`min-h-[30px] rounded-lg px-2 text-[10.5px] font-semibold transition-colors whitespace-nowrap ${
                      chartLimit === lim
                        ? 'bg-sky-500/25 text-sky-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lim === 100 ? 'Đủ 100' : `Top ${lim}`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101829]/95">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-3.5 py-2.5 text-[11px] font-semibold text-slate-400">
              <span>
                {subTab === 'billboard'
                  ? `Billboard Hot 100 · ${regionMeta.shortLabel}`
                  : `${viewedRegionMeta.regionalChartTitle} · ${viewedRegionMeta.shortLabel}`}
              </span>
              <span className="tabular-nums">
                {visibleChartEntries.length}/{filteredChartEntries.length} ca khúc
              </span>
            </div>

            {visibleChartEntries.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-400">
                Không tìm thấy ca khúc khớp bộ lọc.
              </div>
            ) : visibleChartEntries.length <= 15 ? (
              <div>
                {visibleChartEntries.map((entry) => (
                  <MusicChartRow
                    key={entry.id}
                    entry={entry}
                    coverSrc={resolveEntryCover(entry)}
                    onBridge={handleBridgeChartEntry}
                  />
                ))}
              </div>
            ) : (
              <VirtualList
                items={visibleChartEntries}
                getItemKey={getChartItemKey}
                estimateItemHeight={estimateChartRowHeight}
                renderItem={renderChartRow}
                scrollMode="container"
                gap={0}
                overscanPx={260}
                fallbackViewportHeight={420}
                className="max-h-[440px] overflow-y-auto"
                ariaLabel="Bảng xếp hạng âm nhạc 1 đến 100"
              />
            )}

            {!chartQuery.trim() && filteredChartEntries.length > 10 && (
              <div className="border-t border-white/[0.06] bg-[#0b1220] p-2 text-center">
                <button
                  type="button"
                  onClick={() =>
                    setChartLimit((prev) =>
                      prev === 10 ? 25 : prev === 25 ? 100 : 10,
                    )
                  }
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-white/[0.06] px-3.5 text-[11.5px] font-semibold text-slate-200 ring-1 ring-inset ring-white/[0.1] hover:bg-white/[0.12]"
                >
                  {chartLimit < 100 ? (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      <span>
                        {chartLimit === 10
                          ? `Mở rộng Top 25`
                          : `Mở rộng đầy đủ 1–${filteredChartEntries.length}`}
                      </span>
                    </>
                  ) : (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      <span>Thu gọn về Top 10</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STOCKS & CRYPTO VIEW */}
      {!isChartsTab && (
        <div className="space-y-2.5">
          {/* Compact Portfolio Strip */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/[0.07] bg-[#101829]/95 p-3">
              <div className="text-[11px] font-medium text-slate-400">
                Giá trị danh mục
              </div>
              <div className="mt-1 text-base font-bold text-slate-50 tabular-nums">
                {formatUsd(netWorth.portfolioValueUsd)}
              </div>
              <div
                className={`mt-0.5 text-[11px] font-semibold tabular-nums ${
                  netWorth.portfolioPnlUsd >= 0
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }`}
              >
                Lãi/lỗ: {formatUsd(netWorth.portfolioPnlUsd, { signed: true })}
              </div>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-[#101829]/95 p-3">
              <div className="text-[11px] font-medium text-slate-400">
                Tiền mặt Cá nhân
              </div>
              <div className="mt-1 text-base font-bold text-sky-100 tabular-nums">
                {formatUsd(economy.personalBalanceUsd)}
              </div>
              <div className="mt-0.5 truncate text-[11px] text-slate-400">
                Sẵn sàng khớp lệnh
              </div>
            </div>
            <div className="col-span-2 rounded-2xl border border-white/[0.07] bg-[#101829]/95 p-3 sm:col-span-1">
              <div className="text-[11px] font-medium text-slate-400">
                Quỹ Công ty
              </div>
              {companyFounded ? (
                <>
                  <div className="mt-1 text-base font-bold text-amber-100 tabular-nums">
                    {formatUsd(economy.companyBalanceUsd)}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-400">
                    {economy.companyName}
                  </div>
                </>
              ) : (
                <>
                  <div className="mt-1 text-sm font-bold text-slate-300">
                    Chưa thành lập
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-500">
                    Mở khi lập công ty
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Company IPO Gate Card (Brand stock only lists after company is founded) */}
          {subTab === 'stock' && !companyFounded && (
            <div className="space-y-2.5 rounded-2xl border border-amber-400/22 bg-[#11192a]/95 p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                    <Lock className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span className="truncate">
                      Cổ phiếu thương hiệu của {mc.name} chưa niêm yết
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                    Mã cổ phiếu riêng chỉ mở giao dịch sau khi bạn thành lập công ty hoặc hãng đĩa trong truyện. Giá IPO khởi điểm dự kiến theo sức ảnh hưởng hiện tại:{' '}
                    <span className="font-bold text-emerald-300 tabular-nums">
                      {formatUsd(estimatedIpoUsd)}
                    </span>{' '}
                    <span className="text-slate-400">
                      (tăng/giảm theo BXH, danh tiếng &amp; hợp đồng).
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCompanyNameDraft(
                      economy.companyName || defaultCompanyMeta.companyName,
                    );
                    setCompanyTickerDraft(
                      economy.companyTicker || defaultCompanyMeta.ticker,
                    );
                    setFoundFormOpen((v) => !v);
                  }}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-amber-500/20 px-3 text-[11.5px] font-semibold text-amber-100 ring-1 ring-inset ring-amber-400/35 transition-colors hover:bg-amber-500/30 whitespace-nowrap"
                >
                  <Building2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{foundFormOpen ? 'Đóng mẫu' : 'Thành lập công ty'}</span>
                </button>
              </div>

              {foundFormOpen && (
                <div className="space-y-2 border-t border-white/[0.07] pt-2.5">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      value={companyNameDraft}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCompanyNameDraft(val);
                        if (!companyTickerDraft) {
                          setCompanyTickerDraft(makeCompanyTicker(val).ticker);
                        }
                      }}
                      placeholder={`Tên công ty (VD: ${defaultCompanyMeta.companyName})`}
                      className="min-h-[38px] w-full rounded-xl bg-[#090f1d] px-3 text-xs text-slate-100 placeholder:text-slate-500 ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-amber-400/50 sm:col-span-2"
                    />
                    <input
                      type="text"
                      value={companyTickerDraft}
                      onChange={(e) =>
                        setCompanyTickerDraft(
                          e.target.value
                            .toUpperCase()
                            .replace(/[^A-Z0-9]/g, '')
                            .slice(0, 6),
                        )
                      }
                      placeholder={`Mã (VD: ${defaultCompanyMeta.ticker})`}
                      className="min-h-[38px] w-full rounded-xl bg-[#090f1d] px-3 text-xs font-bold uppercase tracking-wide text-amber-100 placeholder:text-slate-500 ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-amber-400/50"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="min-w-[160px] flex-1">
                      <CurrencyInput
                        value={seedCapitalDraft}
                        onChangeValue={setSeedCapitalDraft}
                        placeholder="Vốn góp ban đầu từ Cá nhân (tùy chọn, VD: 5.000)"
                        className="min-h-[38px] w-full rounded-xl bg-[#090f1d] px-3 text-xs font-semibold text-slate-100 tabular-nums placeholder:text-slate-500 ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-amber-400/50"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleFoundCompany}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500/24 px-3.5 text-xs font-bold text-emerald-50 ring-1 ring-inset ring-emerald-400/45 transition-colors hover:bg-emerald-500/34 whitespace-nowrap"
                    >
                      <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                      <span>Mở công ty &amp; IPO {formatUsd(estimatedIpoUsd)}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Asset Ticker Board */}
          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101829]/95">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-3.5 py-2.5 text-[11px] font-semibold text-slate-400">
              <span>
                {subTab === 'stock'
                  ? companyFounded
                    ? 'Cổ phiếu Thương hiệu & Tập đoàn Giải trí'
                    : 'Cổ phiếu các Tập đoàn Giải trí'
                  : 'Thị trường Coin / Tài sản số'}
              </span>
              <div className="flex items-center gap-2.5">
                {subTab === 'stock' && onOpenContracts && (
                  <button
                    type="button"
                    onClick={onOpenContracts}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 transition-colors hover:text-sky-200 whitespace-nowrap"
                  >
                    <FileSignature className="h-3 w-3 shrink-0" />
                    <span>Xem Hợp đồng</span>
                  </button>
                )}
                <span className="tabular-nums">Chạm mã để Mua / Bán</span>
              </div>
            </div>
            <div className="divide-y divide-white/[0.05]">
              {filteredAssets.map((asset) => {
                const isUp = asset.changePct >= 0;
                const holding = holdingsByAssetId.get(asset.id);
                const expanded = selectedAssetId === asset.id;
                const holdingValue = holding
                  ? holding.quantity * asset.priceUsd
                  : 0;
                const holdingPnl = holding
                  ? (asset.priceUsd - holding.avgCostUsd) * holding.quantity
                  : 0;

                const parsedQty = Math.max(0, parseFormattedMoney(tradeQtyDraft));
                const orderTotal = parsedQty * asset.priceUsd;
                const activeBalance =
                  tradeAccount === 'company' && companyFounded
                    ? economy.companyBalanceUsd
                    : economy.personalBalanceUsd;
                const ipoPrice =
                  asset.isStoryLinked &&
                  typeof economy.companyInitialSharePriceUsd === 'number' &&
                  economy.companyInitialSharePriceUsd > 0
                    ? economy.companyInitialSharePriceUsd
                    : null;
                const vsIpoPct =
                  ipoPrice && ipoPrice > 0
                    ? ((asset.priceUsd - ipoPrice) / ipoPrice) * 100
                    : null;

                return (
                  <div
                    key={asset.id}
                    className={
                      asset.isStoryLinked ? 'bg-amber-500/[0.045]' : ''
                    }
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectAsset(asset)}
                      className="flex min-h-[60px] w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-white/[0.035]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[13px] font-bold tracking-tight text-slate-50">
                            {asset.symbol}
                          </span>
                          <span className="truncate text-[11.5px] text-slate-400">
                            {asset.name}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10.5px] text-slate-400">
                          <span>{asset.sector}</span>
                          {ipoPrice !== null && (
                            <>
                              <span>·</span>
                              <span className="font-medium text-amber-200/90 tabular-nums">
                                IPO {formatUsd(ipoPrice)}
                                {vsIpoPct !== null && Math.abs(vsIpoPct) >= 0.1
                                  ? ` (${formatSignedPct(vsIpoPct)})`
                                  : ''}
                              </span>
                            </>
                          )}
                          {holding && (
                            <>
                              <span>·</span>
                              <span className="font-semibold text-sky-300 tabular-nums">
                                Đang giữ: {holding.quantity} (
                                {formatUsd(holdingValue)})
                              </span>
                            </>
                          )}
                        </div>
                        {asset.storyDriver && (
                          <p className="mt-0.5 truncate text-[10.5px] text-amber-200/85">
                            {asset.storyDriver}
                          </p>
                        )}
                      </div>

                      <div className="hidden sm:block">
                        <MiniSparkline points={asset.history} positive={isUp} />
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="text-[13px] font-bold text-slate-50 tabular-nums">
                          {formatUsd(asset.priceUsd)}
                        </div>
                        <div
                          className={`mt-0.5 inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${
                            isUp ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {isUp ? (
                            <TrendingUp className="h-3 w-3 shrink-0" />
                          ) : (
                            <TrendingDown className="h-3 w-3 shrink-0" />
                          )}
                          <span>{formatSignedPct(asset.changePct)}</span>
                        </div>
                      </div>
                    </button>

                    {/* Inline Buy / Sell Ticket */}
                    {expanded && (
                      <div className="space-y-2.5 border-t border-white/[0.06] bg-[#0b1220] px-3.5 py-3">
                        {holding && (
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                            <span className="tabular-nums">
                              Vị thế: <strong>{holding.quantity}</strong>{' '}
                              {asset.symbol} · Giá vốn{' '}
                              <strong>{formatUsd(holding.avgCostUsd)}</strong>
                            </span>
                            <span
                              className={`font-semibold tabular-nums ${
                                holdingPnl >= 0
                                  ? 'text-emerald-400'
                                  : 'text-rose-400'
                              }`}
                            >
                              P/L: {formatUsd(holdingPnl, { signed: true })}
                            </span>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="inline-flex rounded-xl bg-[#070c17] p-1 ring-1 ring-inset ring-white/[0.07]">
                            <button
                              type="button"
                              onClick={() => setTradeSide('buy')}
                              className={`min-h-[34px] rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                                tradeSide === 'buy'
                                  ? 'bg-emerald-500/26 text-emerald-100 ring-1 ring-inset ring-emerald-400/45'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              Mua vào
                            </button>
                            <button
                              type="button"
                              onClick={() => setTradeSide('sell')}
                              className={`min-h-[34px] rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                                tradeSide === 'sell'
                                  ? 'bg-rose-500/26 text-rose-100 ring-1 ring-inset ring-rose-400/45'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              Bán ra
                            </button>
                          </div>

                          <div className="inline-flex items-center gap-1 rounded-xl bg-[#070c17] p-1 ring-1 ring-inset ring-white/[0.07]">
                            <Wallet className="ml-1.5 h-3.5 w-3.5 text-slate-400" />
                            <button
                              type="button"
                              onClick={() => setTradeAccount('personal')}
                              className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-semibold ${
                                tradeAccount === 'personal'
                                  ? 'bg-sky-500/24 text-sky-100'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              Cá nhân
                            </button>
                            <button
                              type="button"
                              disabled={!companyFounded}
                              title={
                                companyFounded
                                  ? `Giao dịch bằng quỹ ${economy.companyName}`
                                  : 'Cần thành lập công ty trước khi dùng quỹ công ty'
                              }
                              onClick={() => setTradeAccount('company')}
                              className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
                                tradeAccount === 'company' && companyFounded
                                  ? 'bg-amber-500/24 text-amber-100'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              Công ty
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={tradeQtyDraft}
                            onChange={(e) => setTradeQtyDraft(e.target.value)}
                            placeholder="Số lượng"
                            className="min-h-[40px] w-28 rounded-xl bg-[#101829] px-3 text-xs font-semibold text-slate-100 tabular-nums ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-sky-400/50"
                          />
                          <div className="flex flex-wrap items-center gap-1">
                            {tradeSide === 'buy' ? (
                              [0.1, 0.25, 0.5].map((ratio) => {
                                const q = Number(
                                  (
                                    (activeBalance * ratio) /
                                    asset.priceUsd
                                  ).toFixed(asset.priceUsd >= 1000 ? 4 : 2),
                                );
                                return (
                                  <button
                                    key={ratio}
                                    type="button"
                                    onClick={() =>
                                      setTradeQtyDraft(String(Math.max(0, q)))
                                    }
                                    className="min-h-[34px] rounded-lg bg-white/[0.05] px-2 text-[11px] font-semibold text-slate-300 hover:bg-white/[0.1] tabular-nums"
                                  >
                                    {Math.round(ratio * 100)}%
                                  </button>
                                );
                              })
                            ) : (
                              [0.25, 0.5, 1].map((ratio) => {
                                const q = holding
                                  ? Number(
                                      (holding.quantity * ratio).toFixed(6),
                                    )
                                  : 0;
                                return (
                                  <button
                                    key={ratio}
                                    type="button"
                                    disabled={!holding}
                                    onClick={() => setTradeQtyDraft(String(q))}
                                    className="min-h-[34px] rounded-lg bg-white/[0.05] px-2 text-[11px] font-semibold text-slate-300 hover:bg-white/[0.1] disabled:opacity-40 tabular-nums"
                                  >
                                    {ratio === 1
                                      ? 'Bán hết'
                                      : `${Math.round(ratio * 100)}%`}
                                  </button>
                                );
                              })
                            )}
                          </div>
                          <div className="ml-auto text-right text-[11px] text-slate-300 tabular-nums">
                            Tổng:{' '}
                            <strong className="text-slate-50">
                              {formatUsd(orderTotal)}
                            </strong>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => handleBridgeAsset(asset)}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-white/[0.05] px-3 text-xs font-semibold text-slate-200 ring-1 ring-inset ring-white/[0.08] hover:bg-white/[0.1]"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                            <span>Đưa vào truyện</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleExecuteTrade(asset)}
                            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold ring-1 ring-inset transition-colors ${
                              tradeSide === 'buy'
                                ? 'bg-emerald-500/26 text-emerald-50 ring-emerald-400/45 hover:bg-emerald-500/36'
                                : 'bg-rose-500/26 text-rose-50 ring-rose-400/45 hover:bg-rose-500/36'
                            }`}
                          >
                            {tradeSide === 'buy' ? (
                              <ArrowDownRight className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span>
                              {tradeSide === 'buy'
                                ? `Xác nhận Mua ${asset.symbol}`
                                : `Xác nhận Bán ${asset.symbol}`}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
