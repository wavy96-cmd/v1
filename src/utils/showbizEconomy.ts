import type {
  ArkState,
  CharacterPersonalAssets,
  PersonalGarageVehicle,
  PersonalRealEstateItem,
  PersonalStudioEquipmentItem,
  PersonalStudioEquipmentSlotType,
  ShowbizBankAccountMode,
  ShowbizBankTransaction,
  ShowbizBankTransactionType,
  ShowbizBusinessCategory,
  ShowbizBusinessVenture,
  ShowbizEconomyState,
  ShowbizLyricBarPresetId,
  ShowbizMarketAsset,
  ShowbizMusicChartBoard,
  ShowbizMusicChartEntry,
  ShowbizPhoneContact,
  ShowbizPhoneState,
  ShowbizPortfolioHolding,
  ShowbizStudioWavFile,
  ShowbizWallpaperConfig,
  ShowbizWallpaperThemeId,
} from '../types/ark';
import {
  normalizeEquipmentCatalogList,
  normalizeGarageList,
  normalizeRealEstateList,
} from './characterPreset';
import {
  formatCompactCountDot,
  formatNumberDot,
  formatUsdStandard,
} from './currencyFormat';
import {
  getShowbizMcProfile,
  isShowbizDramaPost,
  sanitizeModernShowbizContextText,
} from './showbizPhone';
import {
  buildRegionMusicChartTop100,
  getShowbizRegionMeta,
  isForeignCreatorForRegion,
  resolveShowbizRegion,
} from './showbizRegionEngine';

export interface ShowbizWallpaperThemeMeta {
  id: ShowbizWallpaperThemeId;
  label: string;
  shortLabel: string;
  vibe: string;
  /** CSS background stack for the iPhone home screen */
  backgroundStyle: string;
  /** Subtle ambient radial glow accent */
  glowColor: string;
  /** Recommended badge tint */
  accentTextClass: string;
}

export const SHOWBIZ_WALLPAPER_THEMES: ReadonlyArray<ShowbizWallpaperThemeMeta> = [
  {
    id: 'dawn_rooftop',
    label: 'Bình minh sân thượng',
    shortLabel: 'Bình minh',
    vibe: 'Sáng sớm dịu nhẹ · Khởi đầu ngày mới',
    backgroundStyle:
      'radial-gradient(120% 85% at 18% 12%, rgba(251, 146, 60, 0.44) 0%, rgba(244, 114, 182, 0.24) 36%, transparent 70%), radial-gradient(95% 75% at 86% 24%, rgba(56, 189, 248, 0.34) 0%, transparent 66%), linear-gradient(170deg, #161d34 0%, #242142 46%, #131c31 100%)',
    glowColor: 'rgba(251, 146, 60, 0.26)',
    accentTextClass: 'text-amber-200',
  },
  {
    id: 'daylight_studio',
    label: 'Ánh sáng phòng thu',
    shortLabel: 'Ban ngày',
    vibe: 'Trời quang hiện đại · Lịch trình ban ngày',
    backgroundStyle:
      'radial-gradient(110% 80% at 80% 10%, rgba(56, 189, 248, 0.42) 0%, rgba(99, 102, 241, 0.2) 42%, transparent 72%), radial-gradient(95% 75% at 14% 78%, rgba(45, 212, 191, 0.24) 0%, transparent 64%), linear-gradient(168deg, #0d1c36 0%, #11294d 48%, #0a1528 100%)',
    glowColor: 'rgba(56, 189, 248, 0.28)',
    accentTextClass: 'text-sky-200',
  },
  {
    id: 'golden_sunset',
    label: 'Hoàng hôn đại lộ',
    shortLabel: 'Hoàng hôn',
    vibe: 'Chiều muộn nắng vàng · Đường phố đô thị',
    backgroundStyle:
      'radial-gradient(120% 85% at 75% 18%, rgba(245, 158, 11, 0.44) 0%, rgba(244, 63, 94, 0.28) 40%, transparent 72%), radial-gradient(90% 70% at 15% 84%, rgba(168, 85, 247, 0.28) 0%, transparent 65%), linear-gradient(172deg, #1f162c 0%, #341a34 45%, #121528 100%)',
    glowColor: 'rgba(245, 158, 11, 0.26)',
    accentTextClass: 'text-orange-200',
  },
  {
    id: 'seoul_neon',
    label: 'Phố đêm ánh đèn',
    shortLabel: 'Phố đêm',
    vibe: 'Buổi tối sầm uất · Showbiz & Neon thành phố',
    backgroundStyle:
      'radial-gradient(110% 80% at 22% 16%, rgba(192, 132, 252, 0.4) 0%, rgba(236, 72, 153, 0.22) 38%, transparent 70%), radial-gradient(95% 75% at 84% 76%, rgba(56, 189, 248, 0.34) 0%, transparent 66%), linear-gradient(168deg, #0b1024 0%, #1a153a 48%, #091326 100%)',
    glowColor: 'rgba(192, 132, 252, 0.3)',
    accentTextClass: 'text-fuchsia-200',
  },
  {
    id: 'midnight_velvet',
    label: 'Nửa đêm tĩnh lặng',
    shortLabel: 'Đêm khuya',
    vibe: 'Khuya muộn trầm ấm · Riêng tư & thư thái',
    backgroundStyle:
      'radial-gradient(105% 75% at 50% 10%, rgba(59, 130, 246, 0.28) 0%, rgba(30, 64, 175, 0.16) 44%, transparent 72%), radial-gradient(85% 65% at 85% 88%, rgba(129, 140, 248, 0.22) 0%, transparent 60%), linear-gradient(180deg, #050814 0%, #0b1224 54%, #060a14 100%)',
    glowColor: 'rgba(99, 102, 241, 0.22)',
    accentTextClass: 'text-indigo-200',
  },
  {
    id: 'concert_spotlight',
    label: 'Ánh đèn sân khấu',
    shortLabel: 'Sân khấu',
    vibe: 'Concert · Comeback · Thảm đỏ rực rỡ',
    backgroundStyle:
      'radial-gradient(105% 85% at 50% 8%, rgba(244, 63, 94, 0.45) 0%, rgba(168, 85, 247, 0.32) 38%, transparent 70%), radial-gradient(90% 70% at 14% 72%, rgba(56, 189, 248, 0.32) 0%, transparent 64%), linear-gradient(168deg, #160c26 0%, #261139 48%, #0a1022 100%)',
    glowColor: 'rgba(244, 63, 94, 0.3)',
    accentTextClass: 'text-rose-200',
  },
  {
    id: 'drama_storm',
    label: 'Cơn mưa thành phố',
    shortLabel: 'Bão dư luận',
    vibe: 'Căng thẳng · Biến cố truyền thông · Đêm mưa',
    backgroundStyle:
      'radial-gradient(110% 80% at 70% 14%, rgba(100, 116, 139, 0.38) 0%, rgba(51, 65, 85, 0.24) 44%, transparent 72%), radial-gradient(85% 65% at 22% 82%, rgba(244, 63, 94, 0.22) 0%, transparent 62%), linear-gradient(175deg, #0b111c 0%, #182234 50%, #090e18 100%)',
    glowColor: 'rgba(148, 163, 184, 0.24)',
    accentTextClass: 'text-slate-200',
  },
  {
    id: 'luxury_champagne',
    label: 'Dạ tiệc Champagne',
    shortLabel: 'Thương hiệu',
    vibe: 'Ký kết hợp đồng · Thời trang · Kinh doanh cao cấp',
    backgroundStyle:
      'radial-gradient(110% 85% at 78% 14%, rgba(234, 179, 8, 0.34) 0%, rgba(217, 119, 6, 0.2) 40%, transparent 70%), radial-gradient(90% 75% at 16% 80%, rgba(16, 185, 129, 0.24) 0%, transparent 64%), linear-gradient(170deg, #141418 0%, #1f1c18 46%, #0c121d 100%)',
    glowColor: 'rgba(234, 179, 8, 0.24)',
    accentTextClass: 'text-amber-200',
  },
];

export interface ResolvedShowbizWallpaper {
  theme: ShowbizWallpaperThemeMeta;
  mode: 'auto' | 'preset' | 'custom';
  locked: boolean;
  customImageData?: string;
  reason: string;
  storyClockSummary: string;
}

export function getWallpaperThemeById(
  id?: ShowbizWallpaperThemeId | null,
): ShowbizWallpaperThemeMeta {
  return (
    SHOWBIZ_WALLPAPER_THEMES.find((t) => t.id === id) ||
    SHOWBIZ_WALLPAPER_THEMES[3]
  );
}

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Collect strictly modern/showbiz sanitized recent story text (zero cultivation/wuxia terms). */
function extractSanitizedRecentStorySignal(
  state: ArkState,
  phone: ShowbizPhoneState,
): {
  text: string;
  hour: number;
  dayKey: string;
  clockSummary: string;
  turnCount: number;
} {
  const clock = state.memory?.storyClock;
  const now = new Date();
  const hasStoryClock = Boolean(clock?.enabled && clock?.initialized);
  const hour = hasStoryClock
    ? Math.max(0, Math.min(23, Number(clock?.hour ?? now.getHours())))
    : now.getHours();
  const minute = hasStoryClock
    ? Math.max(0, Math.min(59, Number(clock?.minute ?? now.getMinutes())))
    : now.getMinutes();
  const day = hasStoryClock ? Number(clock?.day || 1) : now.getDate();
  const month = hasStoryClock ? Number(clock?.month || 1) : now.getMonth() + 1;
  const year = hasStoryClock ? Number(clock?.year || now.getFullYear()) : now.getFullYear();

  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  const dayPart =
    hour >= 5 && hour < 9
      ? 'Sáng sớm'
      : hour >= 9 && hour < 17
        ? 'Ban ngày'
        : hour >= 17 && hour < 19
          ? 'Chiều muộn'
          : hour >= 19 && hour < 23
            ? 'Buổi tối'
            : 'Đêm khuya';
  const clockSummary = hasStoryClock
    ? `${hh}:${mm} · ${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year} · ${dayPart}`
    : `${hh}:${mm} · ${dayPart}`;

  const recentTurns = (state.turns || [])
    .slice(-3)
    .map((t) => `${t.user || ''}\n${t.assistant || ''}`)
    .join('\n');
  const recentPosts = (phone.posts || [])
    .slice(0, 6)
    .map((p) => `${p.content || ''} ${(p.hashtags || []).join(' ')}`)
    .join('\n');
  const worldSnippet = `${state.world?.setting || ''} ${state.world?.atmosphere || ''}`;

  const sanitized = sanitizeModernShowbizContextText(
    `${recentTurns}\n${recentPosts}\n${worldSnippet}`,
  ).toLowerCase();

  return {
    text: sanitized,
    hour,
    dayKey: `${year}-${month}-${day}-${Math.floor(hour / 3)}`,
    clockSummary,
    turnCount: (state.turns || []).length,
  };
}

export function resolveShowbizWallpaper(
  state: ArkState,
  phone: ShowbizPhoneState,
): ResolvedShowbizWallpaper {
  const wp: ShowbizWallpaperConfig = phone.wallpaper || { mode: 'auto' };
  const locked = Boolean(wp.locked);
  const signal = extractSanitizedRecentStorySignal(state, phone);

  if (wp.mode === 'custom' && wp.customImageData) {
    return {
      theme: getWallpaperThemeById(wp.presetId || wp.lastAutoThemeId || 'seoul_neon'),
      mode: 'custom',
      locked,
      customImageData: wp.customImageData,
      reason: 'Ảnh nền tùy chỉnh của bạn',
      storyClockSummary: signal.clockSummary,
    };
  }

  if (wp.mode === 'preset' && wp.presetId) {
    const chosen = getWallpaperThemeById(wp.presetId);
    return {
      theme: chosen,
      mode: 'preset',
      locked,
      reason: `Chủ đề đã chọn: ${chosen.label}`,
      storyClockSummary: signal.clockSummary,
    };
  }

  if (locked && wp.lastAutoThemeId) {
    const lockedTheme = getWallpaperThemeById(wp.lastAutoThemeId);
    return {
      theme: lockedTheme,
      mode: 'auto',
      locked: true,
      reason: `Đang khóa nền: ${lockedTheme.label}`,
      storyClockSummary: signal.clockSummary,
    };
  }

  const txt = signal.text;
  let pickedId: ShowbizWallpaperThemeId;
  let reason: string;

  if (
    /(scandal|phốt|bão dư luận|tẩy chay|khủng hoảng|bệnh viện|cấp cứu|tai nạn|chia tay|cãi vã|mưa bão|trời mưa)/i.test(
      txt,
    )
  ) {
    pickedId = 'drama_storm';
    reason = 'Tự đổi theo không khí biến cố / truyền thông trong truyện';
  } else if (
    /(concert|sân khấu|live show|liveshow|comeback|mv mới|album|thảm đỏ|trao giải|biểu diễn|encore|tour diễn|fanmeeting|coachella)/i.test(
      txt,
    )
  ) {
    pickedId = 'concert_spotlight';
    reason = 'Tự đổi theo không khí sân khấu & sự kiện showbiz';
  } else if (
    /(ký hợp đồng|thương hiệu|đại sứ|thời trang|fashion week|dạ tiệc|gala|đầu tư|công ty|doanh nghiệp|cổ phiếu|sang trọng|penthouse|triệu đô)/i.test(
      txt,
    )
  ) {
    pickedId = 'luxury_champagne';
    reason = 'Tự đổi theo mạch kinh doanh & tiệc thương hiệu';
  } else if (signal.hour >= 5 && signal.hour < 9) {
    pickedId = 'dawn_rooftop';
    reason = 'Tự đổi theo khung giờ sáng sớm trong truyện';
  } else if (signal.hour >= 9 && signal.hour < 17) {
    pickedId = 'daylight_studio';
    reason = 'Tự đổi theo khung giờ ban ngày trong truyện';
  } else if (signal.hour >= 17 && signal.hour < 19) {
    pickedId = 'golden_sunset';
    reason = 'Tự đổi theo khung giờ chiều hoàng hôn';
  } else if (signal.hour >= 19 && signal.hour < 23) {
    pickedId = 'seoul_neon';
    reason = 'Tự đổi theo không khí phố đêm showbiz';
  } else {
    pickedId = 'midnight_velvet';
    reason = 'Tự đổi theo khung giờ đêm khuya yên tĩnh';
  }

  return {
    theme: getWallpaperThemeById(pickedId),
    mode: 'auto',
    locked: false,
    reason,
    storyClockSummary: signal.clockSummary,
  };
}

// ============================================================================
// FORMATTING HELPERS
// ============================================================================

export function formatUsd(
  amount: number,
  opts?: { compact?: boolean; signed?: boolean },
): string {
  return formatUsdStandard(amount, opts);
}

export function formatVndApprox(usd: number): string {
  const vnd = Math.round((Number.isFinite(usd) ? usd : 0) * 25_400);
  const abs = Math.abs(vnd);
  const sign = vnd < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}${formatNumberDot(abs / 1_000_000_000, { maxDecimals: 2 })} tỷ ₫`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${formatNumberDot(abs / 1_000_000, { maxDecimals: 1 })} triệu ₫`;
  }
  return `${sign}${formatNumberDot(abs, { maxDecimals: 0 })} ₫`;
}

export function formatSignedPct(pct: number): string {
  const val = Number.isFinite(pct) ? pct : 0;
  return `${val > 0 ? '+' : ''}${formatNumberDot(val, { minDecimals: 2, maxDecimals: 2 })}%`;
}

// ============================================================================
// REAL-WORLD + STORY-LINKED MUSIC CHARTS (BILLBOARD HOT 100 & MELON TOP 100)
// ============================================================================

interface ChartSeedTrack {
  id: string;
  title: string;
  artist: string;
  baseScore: number;
  weeks: number;
  streamsLabel: string;
}

const BILLBOARD_REAL_SEEDS: ReadonlyArray<ChartSeedTrack> = [
  { id: 'bb_apt', title: 'APT.', artist: 'ROSÉ & Bruno Mars', baseScore: 96, weeks: 14, streamsLabel: '48.2M streams' },
  { id: 'bb_dwas', title: 'Die With A Smile', artist: 'Lady Gaga & Bruno Mars', baseScore: 95, weeks: 21, streamsLabel: '46.7M streams' },
  { id: 'bb_birds', title: 'BIRDS OF A FEATHER', artist: 'Billie Eilish', baseScore: 91, weeks: 28, streamsLabel: '39.4M streams' },
  { id: 'bb_espresso', title: 'Espresso', artist: 'Sabrina Carpenter', baseScore: 89, weeks: 31, streamsLabel: '35.8M streams' },
  { id: 'bb_timeless', title: 'Timeless', artist: 'The Weeknd & Playboi Carti', baseScore: 87, weeks: 12, streamsLabel: '33.1M streams' },
  { id: 'bb_luther', title: 'luther', artist: 'Kendrick Lamar & SZA', baseScore: 86, weeks: 9, streamsLabel: '31.9M streams' },
  { id: 'bb_mantra', title: 'Mantra', artist: 'JENNIE', baseScore: 83, weeks: 10, streamsLabel: '28.5M streams' },
  { id: 'bb_rockstar', title: 'ROCKSTAR', artist: 'LISA', baseScore: 81, weeks: 15, streamsLabel: '26.4M streams' },
  { id: 'bb_cruel', title: 'Cruel Summer', artist: 'Taylor Swift', baseScore: 79, weeks: 52, streamsLabel: '24.8M streams' },
  { id: 'bb_taste', title: 'Taste', artist: 'Sabrina Carpenter', baseScore: 77, weeks: 18, streamsLabel: '23.1M streams' },
];

const MELON_REAL_SEEDS: ReadonlyArray<ChartSeedTrack> = [
  { id: 'ml_apt', title: 'APT.', artist: 'ROSÉ & Bruno Mars', baseScore: 97, weeks: 14, streamsLabel: '642K ULs' },
  { id: 'ml_whiplash', title: 'Whiplash', artist: 'aespa', baseScore: 93, weeks: 11, streamsLabel: '518K ULs' },
  { id: 'ml_power', title: 'POWER', artist: 'G-DRAGON', baseScore: 92, weeks: 8, streamsLabel: '495K ULs' },
  { id: 'ml_happy', title: 'HAPPY', artist: 'DAY6', baseScore: 89, weeks: 24, streamsLabel: '441K ULs' },
  { id: 'ml_mantra', title: 'Mantra', artist: 'JENNIE', baseScore: 87, weeks: 10, streamsLabel: '412K ULs' },
  { id: 'ml_supernova', title: 'Supernova', artist: 'aespa', baseScore: 85, weeks: 29, streamsLabel: '389K ULs' },
  { id: 'ml_lovewins', title: 'Love wins all', artist: 'IU', baseScore: 83, weeks: 34, streamsLabel: '364K ULs' },
  { id: 'ml_supernatural', title: 'Supernatural', artist: 'NewJeans', baseScore: 81, weeks: 22, streamsLabel: '338K ULs' },
  { id: 'ml_lmf', title: 'LOVE, MONEY, FAME', artist: 'SEVENTEEN', baseScore: 79, weeks: 12, streamsLabel: '315K ULs' },
  { id: 'ml_toxic', title: 'toxic till the end', artist: 'ROSÉ', baseScore: 78, weeks: 6, streamsLabel: '302K ULs' },
];

const STORY_SONG_TITLE_POOL = [
  'Midnight Spotlight',
  'Neon Heartbeat',
  'After Hours',
  'Velvet City',
  'City Lights (Live)',
  'No Sleep Tonight',
  'Crown & Static',
  'Golden Encore',
];

function isMusicOrShowbizContact(contact: ShowbizPhoneContact): boolean {
  const hay = `${contact.role || ''} ${contact.relation || ''}`.toLowerCase();
  return /(ca sĩ|idol|thần tượng|rapper|nhạc sĩ|producer|nghệ sĩ|singer|artist|vocal|dj|nhóm nhạc|band|star|ngôi sao|diễn viên|mc|kpop|vpop|showbiz)/i.test(
    hay,
  );
}

/**
 * Quy tắc chống ưu tiên BXH 1–100:
 * - TUYỆT ĐỐI KHÔNG tự ý nhét Main vào Billboard Hot 100 hoặc BXH Khu vực nếu Main chưa có sản phẩm đạt đủ mốc stream thực tế!
 * - Chỉ xét sản phẩm âm nhạc thực sự đã phát hành của Main có lượt stream/view vượt ngưỡng vào Top 100.
 * - Các NPC nổi tiếng hạng A trong save (follower >= 3.000.000) vẫn có thể cạnh tranh vị trí tương ứng sức hút thật.
 */
function buildStoryChartCandidates(
  state: ArkState,
  phone: ShowbizPhoneState,
): Array<{
  key: string;
  artist: string;
  title: string;
  contactId?: string;
  score: number;
  dailyStreams: number;
  isMc?: boolean;
  storyNote: string;
}> {
  const candidates: Array<{
    key: string;
    artist: string;
    title: string;
    contactId?: string;
    score: number;
    dailyStreams: number;
    isMc?: boolean;
    storyNote: string;
  }> = [];

  // Chỉ đưa bài nhạc thật của Main vào ứng viên nếu đạt mốc stream ngày thực tế (>= 350.000/ngày)
  for (const rel of phone.musicReleases || []) {
    const daily =
      typeof rel.spotifyDailyStreams === 'number' && rel.spotifyDailyStreams > 0
        ? rel.spotifyDailyStreams
        : Math.round((rel.spotifyStreams || rel.viewsCount || 0) * 0.14);
    if (daily >= 350_000) {
      const score = Math.min(
        98,
        Math.max(38, Math.round(36 + Math.log10(daily / 250_000) * 34)),
      );
      candidates.push({
        key: `mc_rel_${rel.id}`,
        artist: rel.artistName,
        title: rel.title,
        score,
        dailyStreams: daily,
        isMc: true,
        storyNote: `Đạt ${formatCompactCountDot(daily)} stream/ngày thực tế`,
      });
    }
  }

  // NPC hạng A thực sự trong save (follower >= 3M)
  const topNpcs = (phone.contacts || [])
    .filter(
      (c) =>
        c.name &&
        isMusicOrShowbizContact(c) &&
        (c.followers || 0) >= 3_000_000,
    )
    .sort((a, b) => (b.followers || 0) - (a.followers || 0))
    .slice(0, 3);

  topNpcs.forEach((c, idx) => {
    const followers = c.followers || 3_000_000;
    const h = stableHash(`npc_${c.id}_${c.name}`);
    const title = STORY_SONG_TITLE_POOL[(h + idx + 2) % STORY_SONG_TITLE_POOL.length];
    const score = Math.max(
      45,
      Math.min(93, Math.round(44 + Math.log10(followers / 1_000_000) * 26)),
    );
    candidates.push({
      key: `story_npc_${c.id}`,
      artist: c.name,
      title,
      contactId: c.id,
      score,
      dailyStreams: Math.round(followers * 0.085),
      storyNote: `Nghệ sĩ trong save · ${formatCompactCountDot(followers)} follower`,
    });
  });

  return candidates;
}

function buildInitialChartBoard(
  board: ShowbizMusicChartBoard,
  state: ArkState,
  phone: ShowbizPhoneState,
  storyCandidates: ReturnType<typeof buildStoryChartCandidates>,
): ShowbizMusicChartEntry[] {
  const region = resolveShowbizRegion(state, phone);
  const meta = getShowbizRegionMeta(region);
  const base100 = buildRegionMusicChartTop100(board, region);
  const cutoffDaily =
    board === 'billboard'
      ? meta.spotifyGlobal100CutoffDaily * 0.55
      : meta.spotifyRegional100CutoffDaily;

  const qualifiedStory = storyCandidates
    .filter((sc) => sc.dailyStreams >= cutoffDaily)
    .map((sc, idx) => ({
      id: `${board}_${sc.key}`,
      board,
      rank: 100,
      prevRank: 100,
      peakRank: 100,
      weeksOnChart: 1 + (idx % 3),
      title: sc.title,
      artist: sc.artist,
      isStoryArtist: true,
      ...(sc.contactId ? { contactId: sc.contactId } : {}),
      streamsLabel:
        board === 'billboard'
          ? `${formatCompactCountDot(sc.dailyStreams * 7)} streams`
          : `${formatCompactCountDot(sc.dailyStreams)}/ngày`,
      trendScore: sc.score,
      storyNote: sc.storyNote,
    }));

  const seen = new Set<string>();
  const combined = [...qualifiedStory, ...base100].filter((item) => {
    const k = `${item.artist.toLowerCase()}::${item.title.toLowerCase()}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  combined.sort((a, b) => b.trendScore - a.trendScore);

  return combined.slice(0, 100).map((item, idx) => {
    const rank = idx + 1;
    const h = stableHash(`${item.id}_${rank}`);
    const prevOffset = (h % 5) - 2;
    const prevRank = Math.max(1, Math.min(100, rank + prevOffset));
    return {
      ...item,
      rank,
      prevRank,
      peakRank: Math.min(item.peakRank || rank, rank),
    };
  });
}

// ============================================================================
// STOCKS & CRYPTO MARKET ENGINE
// ============================================================================

interface MarketAssetSeed {
  id: string;
  symbol: string;
  name: string;
  kind: 'stock' | 'crypto';
  sector: string;
  basePriceUsd: number;
  volatility: number;
}

const MARKET_ASSET_SEEDS: ReadonlyArray<MarketAssetSeed> = [
  // Entertainment, Luxury & Global Tech Stocks
  { id: 'stk_hybe', symbol: 'HYBE', name: 'HYBE Corporation', kind: 'stock', sector: 'Giải trí K-Pop', basePriceUsd: 162.4, volatility: 0.045 },
  { id: 'stk_sm', symbol: 'SME', name: 'SM Entertainment', kind: 'stock', sector: 'Giải trí K-Pop', basePriceUsd: 68.8, volatility: 0.048 },
  { id: 'stk_yg', symbol: 'YGE', name: 'YG Entertainment', kind: 'stock', sector: 'Giải trí K-Pop', basePriceUsd: 42.5, volatility: 0.055 },
  { id: 'stk_jyp', symbol: 'JYPE', name: 'JYP Entertainment', kind: 'stock', sector: 'Giải trí K-Pop', basePriceUsd: 54.2, volatility: 0.042 },
  { id: 'stk_lyv', symbol: 'LYV', name: 'Live Nation Ent.', kind: 'stock', sector: 'Concert & Tour', basePriceUsd: 138.9, volatility: 0.032 },
  { id: 'stk_spot', symbol: 'SPOT', name: 'Spotify Technology', kind: 'stock', sector: 'Streaming Nhạc', basePriceUsd: 472.5, volatility: 0.036 },
  { id: 'stk_lvmh', symbol: 'LVMH', name: 'LVMH Luxury Group', kind: 'stock', sector: 'Thời trang Xa xỉ', basePriceUsd: 718.0, volatility: 0.025 },
  { id: 'stk_nflx', symbol: 'NFLX', name: 'Netflix Inc.', kind: 'stock', sector: 'Phim & Media', basePriceUsd: 894.2, volatility: 0.034 },
  { id: 'stk_aapl', symbol: 'AAPL', name: 'Apple Inc.', kind: 'stock', sector: 'Công nghệ', basePriceUsd: 232.6, volatility: 0.022 },
  // Major Crypto Coins
  { id: 'cry_btc', symbol: 'BTC', name: 'Bitcoin', kind: 'crypto', sector: 'Layer 1', basePriceUsd: 94250, volatility: 0.058 },
  { id: 'cry_eth', symbol: 'ETH', name: 'Ethereum', kind: 'crypto', sector: 'Smart Contract', basePriceUsd: 3380, volatility: 0.068 },
  { id: 'cry_sol', symbol: 'SOL', name: 'Solana', kind: 'crypto', sector: 'High-Speed L1', basePriceUsd: 214.5, volatility: 0.085 },
  { id: 'cry_bnb', symbol: 'BNB', name: 'BNB', kind: 'crypto', sector: 'Exchange Token', basePriceUsd: 648.0, volatility: 0.052 },
  { id: 'cry_ton', symbol: 'TON', name: 'Toncoin', kind: 'crypto', sector: 'Social Web3', basePriceUsd: 5.84, volatility: 0.082 },
];

function makeInitialHistory(base: number, seedKey: string, vol: number): number[] {
  const points: number[] = [];
  let cursor = base * 0.965;
  for (let i = 0; i < 8; i++) {
    const h = stableHash(`${seedKey}_${i}`);
    const pct = (((h % 1000) / 1000) - 0.48) * vol * 1.1;
    cursor = Math.max(0.01, cursor * (1 + pct));
    points.push(Number(cursor.toFixed(base >= 10 ? 2 : 4)));
  }
  points.push(Number(base.toFixed(base >= 10 ? 2 : 4)));
  return points;
}

export function makeCompanyTicker(name: string): {
  ticker: string;
  companyName: string;
} {
  const clean = (name || 'Studio')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .trim();
  const words = clean.split(/\s+/).filter(Boolean);
  let ticker =
    words.length >= 2
      ? words
          .slice(0, 4)
          .map((w) => w[0])
          .join('')
          .toUpperCase()
      : (words[0] || 'STDO').slice(0, 4).toUpperCase();
  if (ticker.length < 3) ticker = `${ticker}ENT`.slice(0, 4);
  const companyName = `${name.trim() || 'Showbiz'} Entertainment`;
  return { ticker, companyName };
}

const COMPANY_FOUNDED_POSITIVE_RE =
  /(?:đã\s*thành\s*lập\s*(?:công\s*ty|hãng\s*đĩa|label|agency|tập\s*đoàn|thương\s*hiệu\s*riêng)|chính\s*thức\s*(?:thành\s*lập|mở|ra\s*mắt|khai\s*trương)\s*(?:công\s*ty|hãng\s*đĩa|label|agency|studio\s*giải\s*trí)|thành\s*lập\s*công\s*ty\s*(?:riêng|giải\s*trí|âm\s*nhạc|quản\s*lý|của\s*(?:riêng\s*)?(?:mình|tôi|cậu|anh|cô))|mở\s*công\s*ty\s*riêng|lập\s*(?:công\s*ty|hãng\s*đĩa|label)\s*riêng|sáng\s*lập\s*(?:công\s*ty|hãng\s*đĩa|label|agency)|đăng\s*ký\s*(?:thành\s*lập\s*công\s*ty|giấy\s*phép\s*kinh\s*doanh|doanh\s*nghiệp)|niêm\s*yết\s*cổ\s*phiếu\s*(?:công\s*ty|thương\s*hiệu)|ceo\s*(?:và|&|kiêm)?\s*(?:nhà\s*)?sáng\s*lập|founded\s+(?:my|his|her|their|an?)\s+(?:own\s+)?(?:company|record\s+label|label|entertainment|agency)|launched\s+(?:my|his|her|their)\s+(?:own\s+)?(?:company|label|entertainment\s+company))/i;

const COMPANY_FOUNDED_NEGATIVE_RE =
  /(?:chưa\s*(?:thành\s*lập|lập|mở|có)\s*(?:công\s*ty|hãng\s*đĩa|label)|dự\s*định\s*(?:sẽ\s*)?(?:thành\s*lập|mở)\s*(?:công\s*ty|hãng\s*đĩa)|muốn\s*(?:sau\s*này\s*)?(?:thành\s*lập|mở)\s*(?:công\s*ty|hãng\s*đĩa)|chưa\s*niêm\s*yết)/i;

function extractCompanyNameFromText(
  text: string,
  fallbackName: string,
): string | undefined {
  if (!text) return undefined;
  const patterns = [
    /(?:thành\s*lập|sáng\s*lập|ra\s*mắt|khai\s*trương|lập)\s+(?:công\s*ty|hãng\s*đĩa|label|agency)\s+(?:giải\s*trí\s+|âm\s*nhạc\s+)?(?:mang\s*tên\s+|tên\s*(?:là\s*)?)?["""'«]?([A-ZÀ-Ỹ][A-Za-zÀ-ỹ0-9&\s.\-]{2,42}?)["""'»]?(?=[,.;!\n)]|\s+(?:tại|ở|với|và|để|sau|nhằm|chính\s*thức|$))/u,
    /(?:founded|launched)\s+(?:the\s+)?(?:company|label|agency)\s+["""']?([A-Z][A-Za-z0-9&\s.\-]{2,42}?)["""']?(?=[,.;!\n)]|\s+(?:in|with|and|to|$))/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    const candidate = (m?.[1] || '').trim().replace(/\s+/g, ' ');
    if (
      candidate.length >= 3 &&
      candidate.length <= 48 &&
      !/^(riêng|của|mình|tôi|mới|giải trí|âm nhạc|nhỏ|lớn)$/i.test(candidate)
    ) {
      return candidate;
    }
  }
  return fallbackName;
}

export function detectMainCompanyFoundedInStory(
  state: ArkState,
  phone: ShowbizPhoneState,
): {
  founded: boolean;
  detectedCompanyName?: string;
  source?: 'story' | 'manual';
} {
  const existing = phone.economy;
  if (existing?.companyFounded === true) {
    return {
      founded: true,
      detectedCompanyName: existing.companyName,
      source: existing.companyFoundedSource || 'manual',
    };
  }
  // Tương thích save cũ: nếu người chơi đã sở hữu cổ phiếu stk_story_company từ trước thì giữ nguyên quyền niêm yết
  if (
    Array.isArray(existing?.holdings) &&
    existing.holdings.some(
      (h) => h.assetId === 'stk_story_company' && h.quantity > 0,
    )
  ) {
    return {
      founded: true,
      detectedCompanyName: existing.companyName,
      source: 'manual',
    };
  }

  const mc = getShowbizMcProfile(state);
  const fallbackName = makeCompanyTicker(mc.name || mc.realName).companyName;
  const snippets: string[] = [];

  if (state.player?.role) snippets.push(state.player.role);
  if (state.player?.description) snippets.push(state.player.description);
  if (state.player?.personalRules) snippets.push(state.player.personalRules);
  if (state.world?.setting) snippets.push(state.world.setting);
  if (state.world?.rules) snippets.push(state.world.rules);
  for (const mem of (state.memory?.entries || []).slice(-20)) {
    if (mem?.title || mem?.content) {
      snippets.push(`${mem.title || ''} ${mem.content || ''}`.trim());
    }
  }
  for (const turn of (state.turns || []).slice(-18)) {
    if (turn?.user) snippets.push(turn.user);
    if (turn?.assistant) snippets.push(turn.assistant);
  }
  for (const post of (phone.posts || []).slice(0, 12)) {
    if (post?.content) snippets.push(post.content);
  }
  for (const news of (phone.newsArticles || []).slice(0, 10)) {
    if (news?.headline) snippets.push(`${news.headline} ${news.subheadline || ''}`);
  }

  // Kiểm tra theo thứ tự mới nhất -> cũ nhất để phát hiện sự kiện thành lập công ty
  for (let i = snippets.length - 1; i >= 0; i -= 1) {
    const raw = sanitizeModernShowbizContextText(snippets[i] || '');
    if (!raw) continue;
    if (COMPANY_FOUNDED_POSITIVE_RE.test(raw)) {
      // Nếu câu khớp phủ định ở ngay cùng đoạn ngắn mà không có câu khẳng định rõ ràng thì bỏ qua
      if (
        COMPANY_FOUNDED_NEGATIVE_RE.test(raw) &&
        !/(?:chính\s*thức\s*thành\s*lập|đã\s*thành\s*lập|niêm\s*yết|khai\s*trương\s*trụ\s*sở)/i.test(
          raw,
        )
      ) {
        continue;
      }
      return {
        founded: true,
        detectedCompanyName: extractCompanyNameFromText(raw, fallbackName),
        source: 'story',
      };
    }
  }

  return { founded: false };
}

/**
 * Giá khởi điểm cổ phiếu thương hiệu của Main khi vừa thành lập công ty:
 * Luôn ở mức thấp sát thực tế ($2.00 – $8.00), thấp hơn nhiều các tập đoàn lớn (YG $42.5, JYP $54.2, SM $68.8, HYBE $162.4).
 */
export function computeInitialBrandSharePriceUsd(
  state: ArkState,
  phone: ShowbizPhoneState,
  companyNameSeed?: string,
): number {
  const stats = phone.creatorStats;
  const followers = Math.max(
    stats?.instaFollowers || 0,
    state.player?.startingStats?.instaFollowers || 0,
  );
  const subs = Math.max(
    stats?.youtubeSubscribers || 0,
    state.player?.startingStats?.youtubeSubscribers || 0,
  );
  const listeners = Math.max(
    stats?.spotifyMonthlyListeners || 0,
    state.player?.startingStats?.spotifyMonthlyListeners || 0,
  );
  const audienceScore =
    followers >= 10_000_000 || listeners >= 12_000_000
      ? 2.8
      : followers >= 2_500_000 || listeners >= 3_500_000
        ? 2.1
        : followers >= 600_000 || subs >= 300_000
          ? 1.4
          : followers >= 100_000
            ? 0.8
            : 0.25;

  const releasesCount = (phone.musicReleases || []).length;
  const releaseBonus = Math.min(0.95, releasesCount * 0.22);

  const contracts = phone.economy?.contracts || [];
  const activeOrDoneContracts = contracts.filter(
    (c) => c.status === 'active' || c.status === 'completed',
  ).length;
  const contractBonus = Math.min(1.1, activeOrDoneContracts * 0.35);

  const cashBase =
    (phone.economy?.personalBalanceUsd || state.player?.assets?.cashUsd || 0) +
    (phone.economy?.companyBalanceUsd || 0);
  const capitalBonus =
    cashBase >= 2_000_000
      ? 0.85
      : cashBase >= 500_000
        ? 0.45
        : cashBase >= 150_000
          ? 0.2
          : 0;

  const seedJitter = ((stableHash(companyNameSeed || state.player?.name || 'brand') % 95) / 100);
  const rawPrice = 2.15 + audienceScore + releaseBonus + contractBonus + capitalBonus + seedJitter;
  return Number(Math.max(2.05, Math.min(7.95, rawPrice)).toFixed(2));
}

export function buildMainCompanyBrandStockAsset(
  state: ArkState,
  phone: ShowbizPhoneState,
  options?: {
    companyName?: string;
    ticker?: string;
    initialPriceUsd?: number;
    driverNote?: string;
  },
): ShowbizMarketAsset {
  const mc = getShowbizMcProfile(state);
  const fallback = makeCompanyTicker(
    options?.companyName || phone.economy?.companyName || mc.name || mc.realName,
  );
  const companyName = (options?.companyName || fallback.companyName).trim();
  const ticker = (
    options?.ticker ||
    phone.economy?.companyTicker ||
    makeCompanyTicker(companyName).ticker
  )
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6) || fallback.ticker;

  const ipoPrice =
    typeof options?.initialPriceUsd === 'number' &&
    Number.isFinite(options.initialPriceUsd) &&
    options.initialPriceUsd > 0
      ? Number(Math.max(2.0, Math.min(8.0, options.initialPriceUsd)).toFixed(2))
      : computeInitialBrandSharePriceUsd(state, phone, companyName);

  const history = makeInitialHistory(ipoPrice, `story_ipo_${ticker}`, 0.032).map(
    (p) => Number(Math.max(1.5, p).toFixed(2)),
  );
  history[history.length - 1] = ipoPrice;
  const prevPriceUsd = history[history.length - 2] || Number((ipoPrice * 0.985).toFixed(2));
  const changePct = Number(
    (((ipoPrice - prevPriceUsd) / Math.max(0.01, prevPriceUsd)) * 100).toFixed(2),
  );

  return {
    id: 'stk_story_company',
    symbol: ticker,
    name: companyName,
    kind: 'stock',
    sector: 'Thương hiệu & Công ty của bạn',
    priceUsd: ipoPrice,
    prevPriceUsd,
    changePct,
    history,
    storyDriver:
      options?.driverNote ||
      `IPO khởi điểm ${formatUsd(ipoPrice)} — biến động theo BXH, danh tiếng & hợp đồng`,
    isStoryLinked: true,
  };
}

export function applyBrandStockEventImpact(
  economy: ShowbizEconomyState,
  deltaPct: number,
  reason: string,
): ShowbizEconomyState {
  if (!economy.companyFounded) return economy;
  const idx = economy.marketAssets.findIndex(
    (a) => a.id === 'stk_story_company' || a.isStoryLinked,
  );
  if (idx < 0) return economy;
  const asset = economy.marketAssets[idx];
  const clampedDelta = Math.max(-0.14, Math.min(0.18, deltaPct));
  const prevPriceUsd = asset.priceUsd;
  const nextPrice = Number(
    Math.max(0.5, prevPriceUsd * (1 + clampedDelta)).toFixed(2),
  );
  const changePct = Number(
    (((nextPrice - prevPriceUsd) / Math.max(0.01, prevPriceUsd)) * 100).toFixed(2),
  );
  const nextAsset: ShowbizMarketAsset = {
    ...asset,
    prevPriceUsd,
    priceUsd: nextPrice,
    changePct,
    history: [...(asset.history || [prevPriceUsd]).slice(-11), nextPrice],
    storyDriver: reason.slice(0, 140),
  };
  const nextAssets = [...economy.marketAssets];
  nextAssets[idx] = nextAsset;
  return {
    ...economy,
    marketAssets: nextAssets,
    lastMarketRefreshAt: Date.now(),
    lastMarketSummary: `${nextAsset.symbol} ${formatUsd(nextPrice)} (${formatSignedPct(changePct)}) — ${reason}`,
  };
}

export function foundMainShowbizCompany(
  state: ArkState,
  phone: ShowbizPhoneState,
  economy: ShowbizEconomyState,
  input?: {
    companyName?: string;
    ticker?: string;
    seedCapitalFromPersonalUsd?: number;
    source?: 'story' | 'manual';
  },
): { ok: true; nextEconomy: ShowbizEconomyState; stock: ShowbizMarketAsset } | { ok: false; error: string } {
  const mc = getShowbizMcProfile(state);
  const defaultMeta = makeCompanyTicker(mc.name || mc.realName);
  const cleanName = (input?.companyName || defaultMeta.companyName)
    .trim()
    .slice(0, 64);
  if (!cleanName) {
    return { ok: false, error: 'Hãy nhập tên công ty/thương hiệu muốn thành lập.' };
  }
  const cleanTicker = (
    input?.ticker || makeCompanyTicker(cleanName).ticker
  )
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6) || defaultMeta.ticker;

  const seedTransfer =
    typeof input?.seedCapitalFromPersonalUsd === 'number' &&
    Number.isFinite(input.seedCapitalFromPersonalUsd) &&
    input.seedCapitalFromPersonalUsd > 0
      ? Math.round(input.seedCapitalFromPersonalUsd)
      : 0;

  if (seedTransfer > economy.personalBalanceUsd) {
    return {
      ok: false,
      error: `Số dư cá nhân không đủ để góp vốn điều lệ (${formatUsd(economy.personalBalanceUsd)} < ${formatUsd(seedTransfer)}).`,
    };
  }

  const now = Date.now();
  const initialPriceUsd = computeInitialBrandSharePriceUsd(
    state,
    { ...phone, economy },
    cleanName,
  );
  const brandStock = buildMainCompanyBrandStockAsset(
    state,
    { ...phone, economy },
    {
      companyName: cleanName,
      ticker: cleanTicker,
      initialPriceUsd,
      driverNote: `Vừa thành lập công ty · Giá IPO khởi điểm ${formatUsd(initialPriceUsd)}`,
    },
  );

  const others = economy.marketAssets.filter(
    (a) => a.id !== 'stk_story_company' && !a.isStoryLinked,
  );
  const nextTransactions = [...economy.transactions];
  if (seedTransfer > 0) {
    nextTransactions.unshift(
      {
        id: `sb_tx_ipo_in_${now}`,
        account: 'company',
        type: 'income',
        title: `Góp vốn điều lệ thành lập ${cleanName}`,
        amountUsd: seedTransfer,
        note: `Mã niêm yết ${cleanTicker} · IPO ${formatUsd(initialPriceUsd)}`,
        createdAt: now + 1,
      },
      {
        id: `sb_tx_ipo_out_${now}`,
        account: 'personal',
        type: 'expense',
        title: `Góp vốn sáng lập ${cleanName}`,
        amountUsd: -seedTransfer,
        note: 'Chuyển vốn thành lập công ty riêng',
        createdAt: now,
      },
    );
  }

  return {
    ok: true,
    stock: brandStock,
    nextEconomy: {
      ...economy,
      companyName: cleanName,
      companyFounded: true,
      companyFoundedAt: economy.companyFoundedAt || now,
      companyTicker: cleanTicker,
      companyInitialSharePriceUsd: initialPriceUsd,
      companyFoundedSource: input?.source || 'manual',
      personalBalanceUsd: Number(
        (economy.personalBalanceUsd - seedTransfer).toFixed(2),
      ),
      companyBalanceUsd: Number(
        (economy.companyBalanceUsd + seedTransfer).toFixed(2),
      ),
      marketAssets: [brandStock, ...others],
      transactions: nextTransactions.slice(0, 120),
      lastMarketRefreshAt: now,
      lastMarketSummary: `Chính thức mở giao dịch ${cleanTicker} (${cleanName}) ở mức khởi điểm ${formatUsd(initialPriceUsd)}.`,
    },
  };
}

// ============================================================================
// BUSINESS PRESETS & INITIAL ECONOMY BUILDER
// ============================================================================

export interface ShowbizBusinessTemplate {
  id: string;
  name: string;
  category: ShowbizBusinessCategory;
  categoryLabel: string;
  minCapitalUsd: number;
  defaultYieldPct: number;
  riskLevel: 'low' | 'medium' | 'high';
  summary: string;
}

export const SHOWBIZ_BUSINESS_TEMPLATES: ReadonlyArray<ShowbizBusinessTemplate> = [
  {
    id: 'tpl_mv',
    name: 'Sản xuất MV & Mini Album',
    category: 'music_project',
    categoryLabel: 'Dự án âm nhạc',
    minCapitalUsd: 28000,
    defaultYieldPct: 16.5,
    riskLevel: 'medium',
    summary: 'Thu bản quyền streaming, BXH và hiệu ứng viral trên MXH.',
  },
  {
    id: 'tpl_fashion',
    name: 'Ra mắt Brand Thời trang / Mỹ phẩm',
    category: 'fashion_brand',
    categoryLabel: 'Thương hiệu',
    minCapitalUsd: 65000,
    defaultYieldPct: 14.0,
    riskLevel: 'medium',
    summary: 'Hưởng lợi mạnh từ danh tiếng nghệ sĩ, thảm đỏ và hợp đồng KOL.',
  },
  {
    id: 'tpl_lounge',
    name: 'Studio Thu âm & Café Lounge',
    category: 'venue_studio',
    categoryLabel: 'Mặt bằng & Studio',
    minCapitalUsd: 45000,
    defaultYieldPct: 9.5,
    riskLevel: 'low',
    summary: 'Dòng tiền đều hằng kỳ, ít bị ảnh hưởng bởi drama truyền thông.',
  },
  {
    id: 'tpl_concert',
    name: 'Tổ chức Live Concert / Fanmeeting',
    category: 'live_event',
    categoryLabel: 'Sự kiện trực tiếp',
    minCapitalUsd: 95000,
    defaultYieldPct: 22.0,
    riskLevel: 'high',
    summary: 'Lợi nhuận cao khi vé cháy hàng, nhạy cảm với lịch trình & dư luận.',
  },
  {
    id: 'tpl_agency',
    name: 'Góp vốn Agency Media & Booking',
    category: 'media_tech',
    categoryLabel: 'Media & Đầu tư',
    minCapitalUsd: 80000,
    defaultYieldPct: 13.5,
    riskLevel: 'medium',
    summary: 'Ăn chia doanh thu quảng cáo, tài trợ thương hiệu và PR nghệ sĩ.',
  },
];

export function getBusinessCategoryLabel(category: ShowbizBusinessCategory): string {
  switch (category) {
    case 'music_project':
      return 'Âm nhạc & MV';
    case 'fashion_brand':
      return 'Thời trang & Brand';
    case 'venue_studio':
      return 'Studio & Café';
    case 'live_event':
      return 'Concert & Sự kiện';
    case 'media_tech':
      return 'Media & Agency';
  }
}

export function createInitialShowbizEconomyState(
  state: ArkState,
  phone: ShowbizPhoneState,
): ShowbizEconomyState {
  const now = Date.now();
  const mc = getShowbizMcProfile(state);
  const companyDetection = detectMainCompanyFoundedInStory(state, phone);
  const defaultMeta = makeCompanyTicker(
    companyDetection.detectedCompanyName || mc.name || mc.realName,
  );
  const companyName = companyDetection.detectedCompanyName || defaultMeta.companyName;
  const ticker = makeCompanyTicker(companyName).ticker;
  const storyCandidates = buildStoryChartCandidates(state, phone);
  const billboard = buildInitialChartBoard('billboard', state, phone, storyCandidates);
  const melon = buildInitialChartBoard('melon', state, phone, storyCandidates);

  const initialBrandPrice = companyDetection.founded
    ? computeInitialBrandSharePriceUsd(state, phone, companyName)
    : undefined;

  const baseGlobalAssets: ShowbizMarketAsset[] = MARKET_ASSET_SEEDS.map((s) => {
    const history = makeInitialHistory(s.basePriceUsd, `${s.id}_${mc.realName}`, s.volatility);
    const prevPriceUsd = history[history.length - 2] || s.basePriceUsd;
    const priceUsd = history[history.length - 1] || s.basePriceUsd;
    return {
      id: s.id,
      symbol: s.symbol,
      name: s.name,
      kind: s.kind,
      sector: s.sector,
      priceUsd,
      prevPriceUsd,
      changePct: Number((((priceUsd - prevPriceUsd) / prevPriceUsd) * 100).toFixed(2)),
      history,
    };
  });

  // Chỉ niêm yết cổ phiếu thương hiệu của Main khi đã thành lập công ty trong truyện/save (giá khởi điểm $2–$8)
  const marketAssets: ShowbizMarketAsset[] = companyDetection.founded
    ? [
        buildMainCompanyBrandStockAsset(state, phone, {
          companyName,
          ticker,
          initialPriceUsd: initialBrandPrice,
        }),
        ...baseGlobalAssets,
      ]
    : baseGlobalAssets;

  const cardDigits = String(1000 + (stableHash(mc.realName || 'main') % 9000));

  const starterTransactions: ShowbizBankTransaction[] = [
    {
      id: `sb_tx_init_1_${now}`,
      account: 'personal',
      type: 'income',
      title: 'Thanh toán cát-xê sự kiện & lịch trình gần nhất',
      amountUsd: 18500,
      note: 'Đối soát thu nhập cá nhân',
      createdAt: now - 3600_000 * 18,
    },
    {
      id: `sb_tx_init_2_${now}`,
      account: 'personal',
      type: 'expense',
      title: 'Chi phí stylist, make-up & ê-kíp riêng',
      amountUsd: -3200,
      note: 'Chuẩn bị trang phục & phòng thu',
      createdAt: now - 3600_000 * 9,
    },
    ...(companyDetection.founded
      ? [
          {
            id: `sb_tx_init_3_${now}`,
            account: 'company' as const,
            type: 'income' as const,
            title: 'Vốn hoạt động & doanh thu ban đầu của công ty',
            amountUsd: 85000,
            note: `Tài khoản doanh nghiệp ${companyName}`,
            createdAt: now - 3600_000 * 28,
          },
        ]
      : []),
  ];

  const starterVentures: ShowbizBusinessVenture[] = companyDetection.founded
    ? [
        {
          id: `sb_biz_init_1_${now}`,
          name: `Studio & Production ${mc.name}`,
          category: 'venue_studio',
          account: 'company',
          investedUsd: 45000,
          valuationUsd: 51500,
          monthlyYieldPct: 10.5,
          riskLevel: 'low',
          status: 'active',
          cyclesSettled: 1,
          totalProfitUsd: 4725,
          lastCycleNetUsd: 4725,
          lastStoryImpact: 'Lịch thu âm và hợp tác nội bộ ổn định',
          createdAt: now - 86400_000 * 14,
          updatedAt: now - 3600_000 * 12,
        },
      ]
    : [];

  const playerAssets = state.player?.assets;
  const seededRealEstate = normalizeRealEstateList(playerAssets?.realEstate || []);
  const seededGarage = normalizeGarageList(playerAssets?.garage || []);
  const seededEquipment = normalizeEquipmentCatalogList(
    playerAssets?.equipmentCatalog || [],
  );
  const initialPersonalBalance =
    playerAssets &&
    typeof playerAssets.cashUsd === 'number' &&
    Number.isFinite(playerAssets.cashUsd) &&
    playerAssets.cashUsd > 0
      ? Number(playerAssets.cashUsd.toFixed(2))
      : 128400;

  return {
    billboard,
    melon,
    marketAssets,
    holdings: [],
    personalBalanceUsd: initialPersonalBalance,
    companyBalanceUsd: companyDetection.founded ? 85000 : 0,
    companyName,
    companyFounded: companyDetection.founded,
    ...(companyDetection.founded
      ? {
          companyFoundedAt: now,
          companyTicker: ticker,
          companyInitialSharePriceUsd: initialBrandPrice,
          companyFoundedSource: companyDetection.source || 'story',
        }
      : {}),
    bankCardLast4: cardDigits,
    transactions: starterTransactions,
    ventures: starterVentures,
    realEstate: seededRealEstate,
    garage: seededGarage,
    equipmentCatalog: seededEquipment,
    ...(seededRealEstate.length > 0 ||
    seededGarage.length > 0 ||
    seededEquipment.length > 0 ||
    (playerAssets && playerAssets.cashUsd > 0)
      ? { assetsSeededFromCharacterAt: now }
      : {}),
    lastChartRefreshAt: now,
    lastMarketRefreshAt: now,
    lastStorySyncTurnCount: (state.turns || []).length,
    lastChartSummary: 'Đồng bộ dữ liệu Billboard Hot 100, BXH Khu vực & nghệ sĩ trong save.',
    lastMarketSummary: companyDetection.founded
      ? `Đang niêm yết ${ticker} (${formatUsd(initialBrandPrice || 3.5)}) cùng cổ phiếu giải trí quốc tế & Coin.`
      : 'Cập nhật cổ phiếu giải trí quốc tế & Coin (cổ phiếu thương hiệu riêng mở sau khi thành lập công ty).',
  };
}

export function ensureShowbizEconomyState(
  state: ArkState,
  phone: ShowbizPhoneState,
): ShowbizEconomyState {
  const existing = phone.economy;
  const region = resolveShowbizRegion(state, phone);
  const existingBillboard = Array.isArray(existing?.billboard) ? existing.billboard : [];
  const existingMelon = Array.isArray(existing?.melon) ? existing.melon : [];
  const existingMarketAssets = Array.isArray(existing?.marketAssets)
    ? existing.marketAssets
    : [];
  const existingHoldings = Array.isArray(existing?.holdings) ? existing.holdings : [];
  const existingTransactions = Array.isArray(existing?.transactions)
    ? existing.transactions
    : [];
  const existingVentures = Array.isArray(existing?.ventures) ? existing.ventures : [];

  if (
    existing &&
    existingBillboard.length > 0 &&
    existingMelon.length > 0 &&
    existingMarketAssets.length > 0
  ) {
    const needsChartRestructure = (
      entries: ShowbizMusicChartEntry[],
    ): boolean =>
      entries.length < 100 ||
      !entries.some((e) => e?.id?.includes(`_${region}_`)) ||
      entries.some(
        (e) =>
          e &&
          !e.isStoryArtist &&
          isForeignCreatorForRegion(`${e.artist || ''} ${e.title || ''}`, region),
      );

    const companyDetection = detectMainCompanyFoundedInStory(state, phone);
    const hasExistingBrandStock = existingMarketAssets.some(
      (a) => a.id === 'stk_story_company' || a.isStoryLinked,
    );
    const hasBrandHolding = existingHoldings.some(
      (h) => h.assetId === 'stk_story_company' && h.quantity > 0,
    );
    const isCompanyFounded = Boolean(
      existing.companyFounded === true || companyDetection.founded || hasBrandHolding,
    );

    let reconciledMarketAssets = existingMarketAssets;
    let resolvedCompanyName = existing.companyName;
    let resolvedCompanyTicker = existing.companyTicker;
    let resolvedInitialSharePrice = existing.companyInitialSharePriceUsd;
    let resolvedFoundedAt = existing.companyFoundedAt;
    let resolvedFoundedSource = existing.companyFoundedSource;

    if (!isCompanyFounded) {
      // Chưa thành lập công ty: không hiển thị / không mở giao dịch mã cổ phiếu thương hiệu của Main
      if (hasExistingBrandStock) {
        reconciledMarketAssets = existingMarketAssets.filter(
          (a) => a.id !== 'stk_story_company' && !a.isStoryLinked,
        );
      }
    } else if (!hasExistingBrandStock) {
      // Vừa phát hiện thành lập công ty trong truyện -> mở niêm yết ở mức giá khởi điểm $2–$8
      resolvedCompanyName =
        companyDetection.detectedCompanyName || existing.companyName;
      resolvedInitialSharePrice = computeInitialBrandSharePriceUsd(
        state,
        phone,
        resolvedCompanyName,
      );
      const brandAsset = buildMainCompanyBrandStockAsset(state, phone, {
        companyName: resolvedCompanyName,
        ticker: resolvedCompanyTicker,
        initialPriceUsd: resolvedInitialSharePrice,
      });
      resolvedCompanyTicker = brandAsset.symbol;
      resolvedFoundedAt = resolvedFoundedAt || Date.now();
      resolvedFoundedSource = resolvedFoundedSource || companyDetection.source || 'story';
      reconciledMarketAssets = [brandAsset, ...existingMarketAssets];
    }

    const sanitizedExisting: ShowbizEconomyState = {
      ...existing,
      companyName: resolvedCompanyName,
      companyFounded: isCompanyFounded,
      ...(resolvedFoundedAt ? { companyFoundedAt: resolvedFoundedAt } : {}),
      ...(resolvedCompanyTicker ? { companyTicker: resolvedCompanyTicker } : {}),
      ...(resolvedInitialSharePrice
        ? { companyInitialSharePriceUsd: resolvedInitialSharePrice }
        : {}),
      ...(resolvedFoundedSource
        ? { companyFoundedSource: resolvedFoundedSource }
        : {}),
      billboard: needsChartRestructure(existingBillboard)
        ? buildRegionMusicChartTop100('billboard', region)
        : existingBillboard,
      melon: needsChartRestructure(existingMelon)
        ? buildRegionMusicChartTop100('melon', region)
        : existingMelon,
      marketAssets: reconciledMarketAssets,
      holdings: existingHoldings,
      transactions: existingTransactions,
      ventures: existingVentures,
      personalBalanceUsd: Number.isFinite(existing.personalBalanceUsd)
        ? existing.personalBalanceUsd
        : 50_000,
      companyBalanceUsd: Number.isFinite(existing.companyBalanceUsd)
        ? existing.companyBalanceUsd
        : 0,
      realEstate: Array.isArray(existing.realEstate) ? existing.realEstate : [],
      garage: Array.isArray(existing.garage) ? existing.garage : [],
      equipmentCatalog: Array.isArray(existing.equipmentCatalog)
        ? existing.equipmentCatalog
        : [],
    };

    if (
      state.player?.assets &&
      !sanitizedExisting.assetsSeededFromCharacterAt &&
      ((state.player.assets.realEstate?.length || 0) > 0 ||
        (state.player.assets.garage?.length || 0) > 0 ||
        (state.player.assets.equipmentCatalog?.length || 0) > 0 ||
        state.player.assets.cashUsd > 0)
    ) {
      return syncCharacterAssetsIntoEconomy(sanitizedExisting, state.player.assets, {
        syncCash: true,
      });
    }
    return sanitizedExisting;
  }
  const fresh = createInitialShowbizEconomyState(state, phone);
  if (!existing) return fresh;
  return {
    ...fresh,
    ...existing,
    billboard: existingBillboard.length > 0 ? existingBillboard : fresh.billboard,
    melon: existingMelon.length > 0 ? existingMelon : fresh.melon,
    marketAssets:
      existingMarketAssets.length > 0 ? existingMarketAssets : fresh.marketAssets,
    holdings: existingHoldings,
    transactions:
      existingTransactions.length > 0 ? existingTransactions : fresh.transactions,
    ventures: existingVentures.length > 0 ? existingVentures : fresh.ventures,
    personalBalanceUsd: Number.isFinite(existing.personalBalanceUsd)
      ? existing.personalBalanceUsd
      : fresh.personalBalanceUsd,
    companyBalanceUsd: Number.isFinite(existing.companyBalanceUsd)
      ? existing.companyBalanceUsd
      : fresh.companyBalanceUsd,
    realEstate:
      Array.isArray(existing.realEstate) && existing.realEstate.length > 0
        ? existing.realEstate
        : fresh.realEstate || [],
    garage:
      Array.isArray(existing.garage) && existing.garage.length > 0
        ? existing.garage
        : fresh.garage || [],
    equipmentCatalog:
      Array.isArray(existing.equipmentCatalog) && existing.equipmentCatalog.length > 0
        ? existing.equipmentCatalog
        : fresh.equipmentCatalog || [],
  };
}

// ============================================================================
// REALISTIC REAL ESTATE, GARAGE & PERSONAL ASSETS CATALOG + OPERATIONS
// ============================================================================

export interface ShowbizRealEstateCatalogItem {
  id: string;
  name: string;
  propertyType: PersonalRealEstateItem['propertyType'];
  location: string;
  marketPriceUsd: number;
  monthlyIncomeUsd: number;
  note: string;
}

export interface ShowbizGarageCatalogItem {
  id: string;
  name: string;
  brand: string;
  vehicleType: PersonalGarageVehicle['vehicleType'];
  marketPriceUsd: number;
  color: string;
  note: string;
}

export const SHOWBIZ_REAL_ESTATE_MARKET: ReadonlyArray<ShowbizRealEstateCatalogItem> = [
  {
    id: 're_mkt_apt_gangnam',
    name: 'Căn hộ High-End Studio Loft',
    propertyType: 'apartment',
    location: 'Khu trung tâm / Riverside',
    marketPriceUsd: 420_000,
    monthlyIncomeUsd: 2_800,
    note: 'Căn hộ riêng cách âm tốt, gần khu giải trí & phòng thu.',
  },
  {
    id: 're_mkt_studio_building',
    name: 'Tòa nhà Phòng thu & Creative Hub',
    propertyType: 'studio_building',
    location: 'Quận nghệ thuật / Downtown',
    marketPriceUsd: 1_250_000,
    monthlyIncomeUsd: 9_500,
    note: 'Tầng trệt cho thuê lounge, tầng trên phòng thu chuẩn Dolby Atmos.',
  },
  {
    id: 're_mkt_penthouse_sky',
    name: 'Skyline Penthouse 360°',
    propertyType: 'penthouse',
    location: 'Tòa tháp trung tâm thành phố',
    marketPriceUsd: 2_850_000,
    monthlyIncomeUsd: 14_000,
    note: 'Thang máy riêng, hầm xe VIP, bảo mật tuyệt đối cho nghệ sĩ hạng A.',
  },
  {
    id: 're_mkt_villa_hill',
    name: 'Biệt thự đồi riêng tư & Hồ bơi vô cực',
    propertyType: 'villa',
    location: 'Beverly / Khu biệt lập ngoại ô',
    marketPriceUsd: 4_600_000,
    monthlyIncomeUsd: 21_000,
    note: 'Khuôn viên kín đáo tránh paparazzi, có phòng nghe nhạc & garage 4 xe.',
  },
  {
    id: 're_mkt_commercial_flagship',
    name: 'Mặt bằng Flagship Lounge & Boutique',
    propertyType: 'commercial',
    location: 'Đại lộ Thời trang trung tâm',
    marketPriceUsd: 3_400_000,
    monthlyIncomeUsd: 24_500,
    note: 'Dòng tiền cho thuê mặt bằng thương hiệu thời trang cao cấp.',
  },
];

export const SHOWBIZ_GARAGE_MARKET: ReadonlyArray<ShowbizGarageCatalogItem> = [
  {
    id: 'car_mkt_sclass',
    name: 'Mercedes-Maybach S580',
    brand: 'Mercedes-Maybach',
    vehicleType: 'luxury_sedan',
    marketPriceUsd: 215_000,
    color: 'Obsidian Black',
    note: 'Khoang sau hạng thương gia, kính tối màu riêng tư đi lịch trình.',
  },
  {
    id: 'car_mkt_g63',
    name: 'Mercedes-AMG G 63',
    brand: 'Mercedes-AMG',
    vehicleType: 'suv',
    marketPriceUsd: 245_000,
    color: 'Matte Graphite',
    note: 'SUV hạng sang được giới nghệ sĩ & producer ưa chuộng.',
  },
  {
    id: 'car_mkt_911gt3',
    name: 'Porsche 911 Carrera GTS',
    brand: 'Porsche',
    vehicleType: 'sports',
    marketPriceUsd: 185_000,
    color: 'Chalk Grey',
    note: 'Thể thao gọn gàng, chạy phố đêm hoặc đường ven biển cực êm.',
  },
  {
    id: 'car_mkt_urus',
    name: 'Lamborghini Urus Performante',
    brand: 'Lamborghini',
    vehicleType: 'suv',
    marketPriceUsd: 320_000,
    color: 'Nero Noctis',
    note: 'Siêu SUV 666 mã lực, đi sự kiện thảm đỏ nổi bật.',
  },
  {
    id: 'car_mkt_ferrari_roma',
    name: 'Ferrari Roma Spider',
    brand: 'Ferrari',
    vehicleType: 'supercar',
    marketPriceUsd: 310_000,
    color: 'Rosso Imola',
    note: 'Grand Tourer thanh lịch chuẩn phong cách điện ảnh.',
  },
  {
    id: 'car_mkt_rolls_spectre',
    name: 'Rolls-Royce Spectre',
    brand: 'Rolls-Royce',
    vehicleType: 'luxury_coupe',
    marketPriceUsd: 490_000,
    color: 'Midnight Sapphire',
    note: 'Coupe điện siêu sang yên tĩnh tuyệt đối, trần sao Starlight.',
  },
  {
    id: 'car_mkt_bentley_gt_speed',
    name: 'Bentley Continental GT Speed',
    brand: 'Bentley',
    vehicleType: 'luxury_coupe',
    marketPriceUsd: 315_000,
    color: 'Beluga Black',
    note: 'Coupe hạng sang Grand Tourer thủ công Anh Quốc, nội thất da khâu tay tinh tế.',
  },
];

export function syncCharacterAssetsIntoEconomy(
  economy: ShowbizEconomyState,
  assets?: CharacterPersonalAssets | null,
  options?: { syncCash?: boolean; replaceLists?: boolean },
): ShowbizEconomyState {
  if (!assets) return economy;
  const now = Date.now();
  const incomingRE = normalizeRealEstateList(assets.realEstate || []);
  const incomingGarage = normalizeGarageList(assets.garage || []);
  const incomingEq = normalizeEquipmentCatalogList(assets.equipmentCatalog || []);

  const mergeByName = <T extends { name: string }>(
    current: T[],
    incoming: T[],
    replace?: boolean,
  ): T[] => {
    if (replace) return incoming;
    const seen = new Set(current.map((item) => item.name.trim().toLowerCase()));
    const merged = [...current];
    for (const item of incoming) {
      const key = item.name.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    }
    return merged;
  };

  const nextRealEstate = mergeByName(
    economy.realEstate || [],
    incomingRE,
    options?.replaceLists,
  );
  const nextGarage = mergeByName(
    economy.garage || [],
    incomingGarage,
    options?.replaceLists,
  );
  const nextEquipment = mergeByName(
    economy.equipmentCatalog || [],
    incomingEq,
    options?.replaceLists,
  );

  const shouldSyncCash =
    Boolean(options?.syncCash) &&
    typeof assets.cashUsd === 'number' &&
    Number.isFinite(assets.cashUsd) &&
    assets.cashUsd > 0;

  return {
    ...economy,
    ...(shouldSyncCash
      ? { personalBalanceUsd: Number(assets.cashUsd.toFixed(2)) }
      : {}),
    realEstate: nextRealEstate,
    garage: nextGarage,
    equipmentCatalog: nextEquipment,
    assetsSeededFromCharacterAt: now,
  };
}

export function buyShowbizRealEstate(
  economy: ShowbizEconomyState,
  item: {
    name: string;
    propertyType: PersonalRealEstateItem['propertyType'];
    location: string;
    priceUsd: number;
    monthlyIncomeUsd?: number;
    note?: string;
  },
  account: ShowbizBankAccountMode = 'personal',
): { ok: boolean; error?: string; nextEconomy?: ShowbizEconomyState; property?: PersonalRealEstateItem } {
  const price = Math.max(0, Number(item.priceUsd) || 0);
  if (!item.name.trim() || price <= 0) {
    return { ok: false, error: 'Tên BĐS và giá mua phải hợp lệ.' };
  }
  const balance =
    account === 'personal'
      ? economy.personalBalanceUsd
      : economy.companyBalanceUsd;
  if (balance < price) {
    return {
      ok: false,
      error: `Số dư ${account === 'personal' ? 'cá nhân' : 'công ty'} không đủ (${formatUsd(balance)} < ${formatUsd(price)}).`,
    };
  }
  const now = Date.now();
  const property: PersonalRealEstateItem = {
    id: `re_${now}_${Math.random().toString(36).slice(2, 6)}`,
    name: item.name.trim().slice(0, 96),
    propertyType: item.propertyType,
    location: item.location.trim().slice(0, 96) || 'Trung tâm thành phố',
    estimatedValueUsd: Number(price.toFixed(2)),
    purchasePriceUsd: Number(price.toFixed(2)),
    ...(item.monthlyIncomeUsd && item.monthlyIncomeUsd > 0
      ? { monthlyIncomeUsd: Number(item.monthlyIncomeUsd.toFixed(2)) }
      : {}),
    ...(item.note?.trim() ? { note: item.note.trim().slice(0, 220) } : {}),
    acquiredAt: now,
  };
  const tx: ShowbizBankTransaction = {
    id: `sb_tx_re_buy_${now}`,
    account,
    type: 'business_invest',
    title: `Mua BĐS: ${property.name}`,
    amountUsd: -Number(price.toFixed(2)),
    note: `${property.location}${property.monthlyIncomeUsd ? ` · Thu nhập ~${formatUsd(property.monthlyIncomeUsd)}/tháng` : ''}`,
    createdAt: now,
  };
  return {
    ok: true,
    property,
    nextEconomy: {
      ...economy,
      personalBalanceUsd:
        account === 'personal'
          ? Math.max(0, Number((economy.personalBalanceUsd - price).toFixed(2)))
          : economy.personalBalanceUsd,
      companyBalanceUsd:
        account === 'company'
          ? Math.max(0, Number((economy.companyBalanceUsd - price).toFixed(2)))
          : economy.companyBalanceUsd,
      realEstate: [property, ...(economy.realEstate || [])],
      transactions: [tx, ...economy.transactions].slice(0, 120),
    },
  };
}

export function sellShowbizRealEstate(
  economy: ShowbizEconomyState,
  propertyId: string,
  account: ShowbizBankAccountMode = 'personal',
): { ok: boolean; error?: string; nextEconomy?: ShowbizEconomyState; proceedsUsd?: number } {
  const list = economy.realEstate || [];
  const target = list.find((p) => p.id === propertyId);
  if (!target) return { ok: false, error: 'Không tìm thấy BĐS cần bán.' };
  const now = Date.now();
  const proceeds = Math.max(0, Number(target.estimatedValueUsd.toFixed(2)));
  const tx: ShowbizBankTransaction = {
    id: `sb_tx_re_sell_${now}`,
    account,
    type: 'income',
    title: `Bán BĐS: ${target.name}`,
    amountUsd: proceeds,
    note: `Thu hồi vốn thị trường · ${target.location}`,
    createdAt: now,
  };
  return {
    ok: true,
    proceedsUsd: proceeds,
    nextEconomy: {
      ...economy,
      personalBalanceUsd:
        account === 'personal'
          ? Number((economy.personalBalanceUsd + proceeds).toFixed(2))
          : economy.personalBalanceUsd,
      companyBalanceUsd:
        account === 'company'
          ? Number((economy.companyBalanceUsd + proceeds).toFixed(2))
          : economy.companyBalanceUsd,
      realEstate: list.filter((p) => p.id !== propertyId),
      transactions: [tx, ...economy.transactions].slice(0, 120),
    },
  };
}

export function buyShowbizGarageVehicle(
  economy: ShowbizEconomyState,
  item: {
    name: string;
    brand: string;
    vehicleType: PersonalGarageVehicle['vehicleType'];
    priceUsd: number;
    color?: string;
    plateNumber?: string;
    note?: string;
  },
  account: ShowbizBankAccountMode = 'personal',
): { ok: boolean; error?: string; nextEconomy?: ShowbizEconomyState; vehicle?: PersonalGarageVehicle } {
  const price = Math.max(0, Number(item.priceUsd) || 0);
  if (!item.name.trim() || price <= 0) {
    return { ok: false, error: 'Tên xe và giá mua phải hợp lệ.' };
  }
  const balance =
    account === 'personal'
      ? economy.personalBalanceUsd
      : economy.companyBalanceUsd;
  if (balance < price) {
    return {
      ok: false,
      error: `Số dư ${account === 'personal' ? 'cá nhân' : 'công ty'} không đủ (${formatUsd(balance)} < ${formatUsd(price)}).`,
    };
  }
  const now = Date.now();
  const vehicle: PersonalGarageVehicle = {
    id: `veh_${now}_${Math.random().toString(36).slice(2, 6)}`,
    name: item.name.trim().slice(0, 96),
    brand: item.brand.trim().slice(0, 48) || item.name.trim().split(/\s+/)[0] || 'Custom',
    vehicleType: item.vehicleType,
    estimatedValueUsd: Number(price.toFixed(2)),
    purchasePriceUsd: Number(price.toFixed(2)),
    ...(item.color?.trim() ? { color: item.color.trim().slice(0, 40) } : {}),
    ...(item.plateNumber?.trim()
      ? { plateNumber: item.plateNumber.trim().slice(0, 24) }
      : {}),
    ...(item.note?.trim() ? { note: item.note.trim().slice(0, 220) } : {}),
    acquiredAt: now,
  };
  const tx: ShowbizBankTransaction = {
    id: `sb_tx_veh_buy_${now}`,
    account,
    type: 'expense',
    title: `Mua xe Garage: ${vehicle.name}`,
    amountUsd: -Number(price.toFixed(2)),
    note: `${vehicle.brand}${vehicle.color ? ` · ${vehicle.color}` : ''}`,
    createdAt: now,
  };
  return {
    ok: true,
    vehicle,
    nextEconomy: {
      ...economy,
      personalBalanceUsd:
        account === 'personal'
          ? Math.max(0, Number((economy.personalBalanceUsd - price).toFixed(2)))
          : economy.personalBalanceUsd,
      companyBalanceUsd:
        account === 'company'
          ? Math.max(0, Number((economy.companyBalanceUsd - price).toFixed(2)))
          : economy.companyBalanceUsd,
      garage: [vehicle, ...(economy.garage || [])],
      transactions: [tx, ...economy.transactions].slice(0, 120),
    },
  };
}

export function sellShowbizGarageVehicle(
  economy: ShowbizEconomyState,
  vehicleId: string,
  account: ShowbizBankAccountMode = 'personal',
): { ok: boolean; error?: string; nextEconomy?: ShowbizEconomyState; proceedsUsd?: number } {
  const list = economy.garage || [];
  const target = list.find((v) => v.id === vehicleId);
  if (!target) return { ok: false, error: 'Không tìm thấy xe cần bán.' };
  const now = Date.now();
  // Realistic resale value (~88% of current valuation)
  const proceeds = Math.max(0, Number((target.estimatedValueUsd * 0.88).toFixed(2)));
  const tx: ShowbizBankTransaction = {
    id: `sb_tx_veh_sell_${now}`,
    account,
    type: 'income',
    title: `Bán xe Garage: ${target.name}`,
    amountUsd: proceeds,
    note: `Giá sang nhượng thị trường (~88%) · ${target.brand}`,
    createdAt: now,
  };
  return {
    ok: true,
    proceedsUsd: proceeds,
    nextEconomy: {
      ...economy,
      personalBalanceUsd:
        account === 'personal'
          ? Number((economy.personalBalanceUsd + proceeds).toFixed(2))
          : economy.personalBalanceUsd,
      companyBalanceUsd:
        account === 'company'
          ? Number((economy.companyBalanceUsd + proceeds).toFixed(2))
          : economy.companyBalanceUsd,
      garage: list.filter((v) => v.id !== vehicleId),
      transactions: [tx, ...economy.transactions].slice(0, 120),
    },
  };
}

export interface ShowbizStudioEquipmentMarketOffer {
  id: string;
  name: string;
  category: PersonalStudioEquipmentItem['category'];
  slotType: PersonalStudioEquipmentSlotType;
  marketPriceUsd: number;
  audioQualityBonus: number;
  mixBonus: number;
  masterBonus: number;
  arrangementBonus: number;
  note: string;
}

export const SHOWBIZ_STUDIO_EQUIPMENT_MARKET: ShowbizStudioEquipmentMarketOffer[] = [
  {
    id: 'eq_mkt_shure_sm7b',
    name: 'Micro Dynamic Shure SM7B + Cloudlifter CL-1',
    category: 'equipment',
    slotType: 'mic',
    marketPriceUsd: 1_200,
    audioQualityBonus: 5,
    mixBonus: 3,
    masterBonus: 1,
    arrangementBonus: 1,
    note: 'Micro vocal gọn gàng cho home studio, rap & thu demo sạch nền.',
  },
  {
    id: 'eq_mkt_neumann_u87',
    name: 'Micro Condenser Neumann U87 Ai + Preamp Apollo x8p',
    category: 'equipment',
    slotType: 'mic',
    marketPriceUsd: 8_500,
    audioQualityBonus: 10,
    mixBonus: 6,
    masterBonus: 4,
    arrangementBonus: 2,
    note: 'Chuẩn thu vocal phòng thu thương mại, dải trung trong trẻo sắc nét.',
  },
  {
    id: 'eq_mkt_neumann_u47',
    name: 'Bộ Micro Vintage Neumann U47 Tube + Preamp Neve 1073',
    category: 'equipment',
    slotType: 'mic',
    marketPriceUsd: 28_500,
    audioQualityBonus: 14,
    mixBonus: 8,
    masterBonus: 6,
    arrangementBonus: 3,
    note: 'Âm vocal dày, ấm, chuẩn thu âm đĩa đơn hạng A & Billboard.',
  },
  {
    id: 'eq_mkt_sony_c800g',
    name: 'Micro Huyền Thoại Sony C-800G PAC + Tube-Tech CL 1B',
    category: 'equipment',
    slotType: 'mic',
    marketPriceUsd: 42_000,
    audioQualityBonus: 17,
    mixBonus: 10,
    masterBonus: 8,
    arrangementBonus: 3,
    note: 'Combo thu vocal top-tier chuyên trị R&B, Hip-Hop & Pop toàn cầu.',
  },
  {
    id: 'eq_mkt_wav_lab_upgrade',
    name: 'Nâng cấp Acoustic & Control Room (Chuẩn Phòng thu Flagship)',
    category: 'studio',
    slotType: 'acoustic',
    marketPriceUsd: 185_000,
    audioQualityBonus: 16,
    mixBonus: 14,
    masterBonus: 12,
    arrangementBonus: 6,
    note: 'Cách âm chuẩn phòng thu Los Angeles, dàn loa kiểm âm Genelec 8361A & hệ thống đèn ambient.',
  },
  {
    id: 'eq_mkt_neve_88r',
    name: 'Bàn Mixer Analog AMS Neve 88R (36-Channel)',
    category: 'equipment',
    slotType: 'mixer',
    marketPriceUsd: 145_000,
    audioQualityBonus: 15,
    mixBonus: 18,
    masterBonus: 10,
    arrangementBonus: 5,
    note: 'Bàn trộn huyền thoại chuyên dùng cho các album đạt giải Grammy.',
  },
  {
    id: 'eq_mkt_dolby_atmos',
    name: 'Hệ thống Mastering Dolby Atmos 7.1.4 Spatial Audio',
    category: 'studio',
    slotType: 'mastering',
    marketPriceUsd: 82_000,
    audioQualityBonus: 13,
    mixBonus: 10,
    masterBonus: 18,
    arrangementBonus: 4,
    note: 'Đạt chuẩn phát hành Spatial Audio trên Apple Music & Spotify.',
  },
  {
    id: 'eq_mkt_vintage_synth',
    name: 'Bộ Synth Analog Prophet-5 & Moog One 16-Voice',
    category: 'instrument',
    slotType: 'instrument',
    marketPriceUsd: 14_500,
    audioQualityBonus: 7,
    mixBonus: 4,
    masterBonus: 3,
    arrangementBonus: 14,
    note: 'Tạo màu âm thanh độc bản cho beat Hip-Hop, R&B & Synth-Pop.',
  },
  {
    id: 'eq_mkt_steinway_d',
    name: 'Đại dương cầm Steinway & Sons Model D Concert Grand',
    category: 'instrument',
    slotType: 'instrument',
    marketPriceUsd: 198_000,
    audioQualityBonus: 11,
    mixBonus: 5,
    masterBonus: 4,
    arrangementBonus: 18,
    note: 'Đặt trung tâm phòng thu / penthouse để sáng tác & quay live session.',
  },
  {
    id: 'eq_mkt_master_catalog',
    name: 'Mua lại 100% Quyền Master Catalog Indie (Gói 5 bản thu)',
    category: 'catalog',
    slotType: 'catalog',
    marketPriceUsd: 120_000,
    audioQualityBonus: 4,
    mixBonus: 2,
    masterBonus: 4,
    arrangementBonus: 4,
    note: 'Tăng doanh thu bản quyền dài hạn và định giá danh mục âm nhạc.',
  },
];

export function inferStudioGearMetadata(item: PersonalStudioEquipmentItem): {
  slotType: PersonalStudioEquipmentSlotType;
  audioQualityBonus: number;
  mixBonus: number;
  masterBonus: number;
  arrangementBonus: number;
  isEquipped: boolean;
} {
  const lower = `${item.name} ${item.note || ''}`.toLowerCase();
  let slotType: PersonalStudioEquipmentSlotType = item.slotType || 'other';
  if (!item.slotType) {
    if (/(micro|mic\b|u47|u87|sm7b|c-?800g|condenser|vocal|preamp)/i.test(lower)) {
      slotType = 'mic';
    } else if (/(mixer|console|neve|ssl|interface|apollo|bàn trộn)/i.test(lower)) {
      slotType = 'mixer';
    } else if (/(master|atmos|spatial|compressor|eq\b|outboard)/i.test(lower)) {
      slotType = 'mastering';
    } else if (/(acoustic|cách âm|control room|genelec|loa kiểm âm|booth|phòng thu|studio)/i.test(lower) || item.category === 'studio') {
      slotType = 'acoustic';
    } else if (/(synth|piano|guitar|drum|dương cầm|nhạc cụ|moog|steinway)/i.test(lower) || item.category === 'instrument') {
      slotType = 'instrument';
    } else if (item.category === 'catalog' || item.category === 'rights') {
      slotType = 'catalog';
    } else {
      slotType = 'other';
    }
  }

  const price = Math.max(0, Number(item.estimatedValueUsd) || 0);
  const tierScore =
    price >= 150_000 ? 15 : price >= 60_000 ? 12 : price >= 20_000 ? 10 : price >= 5_000 ? 7 : price >= 1_000 ? 5 : 3;

  const audioQualityBonus =
    item.audioQualityBonus && item.audioQualityBonus > 0
      ? item.audioQualityBonus
      : slotType === 'mic'
        ? Math.min(18, tierScore + 3)
        : slotType === 'acoustic'
          ? Math.min(18, tierScore + 2)
          : slotType === 'mixer' || slotType === 'mastering'
            ? Math.min(16, tierScore + 1)
            : Math.min(12, tierScore);

  const mixBonus =
    item.mixBonus && item.mixBonus > 0
      ? item.mixBonus
      : slotType === 'mixer'
        ? Math.min(20, tierScore + 5)
        : slotType === 'acoustic'
          ? Math.min(16, tierScore + 2)
          : Math.max(2, Math.round(tierScore * 0.6));

  const masterBonus =
    item.masterBonus && item.masterBonus > 0
      ? item.masterBonus
      : slotType === 'mastering'
        ? Math.min(20, tierScore + 6)
        : slotType === 'acoustic'
          ? Math.min(14, tierScore)
          : Math.max(1, Math.round(tierScore * 0.5));

  const arrangementBonus =
    item.arrangementBonus && item.arrangementBonus > 0
      ? item.arrangementBonus
      : slotType === 'instrument'
        ? Math.min(20, tierScore + 6)
        : Math.max(1, Math.round(tierScore * 0.4));

  // Với save cũ chưa có cờ equippedInStudio: tự động coi phòng thu gốc (category === 'studio') là đang lắp, còn thiết bị lẻ có thể bấm lắp vào phòng thu
  const isEquipped =
    typeof item.equippedInStudio === 'boolean'
      ? item.equippedInStudio
      : item.category === 'studio';

  return {
    slotType,
    audioQualityBonus,
    mixBonus,
    masterBonus,
    arrangementBonus,
    isEquipped,
  };
}

export interface ShowbizStudioMetrics {
  studioName: string;
  equippedItems: Array<
    PersonalStudioEquipmentItem & {
      resolvedSlot: PersonalStudioEquipmentSlotType;
      resolvedQuality: number;
      resolvedMix: number;
      resolvedMaster: number;
      resolvedArrangement: number;
    }
  >;
  unequippedItems: Array<
    PersonalStudioEquipmentItem & {
      resolvedSlot: PersonalStudioEquipmentSlotType;
      resolvedQuality: number;
      resolvedMix: number;
      resolvedMaster: number;
      resolvedArrangement: number;
    }
  >;
  equippedCount: number;
  micCount: number;
  studioValueUsd: number;
  totalCatalogValueUsd: number;
  audioQualityScore: number;
  vocalClarityScore: number;
  mixScore: number;
  masterScore: number;
  arrangementScore: number;
  tierLabel: string;
}

export function computeShowbizStudioMetrics(
  economy: ShowbizEconomyState,
): ShowbizStudioMetrics {
  const list = economy.equipmentCatalog || [];
  const equippedItems: ShowbizStudioMetrics['equippedItems'] = [];
  const unequippedItems: ShowbizStudioMetrics['unequippedItems'] = [];

  let equippedValueUsd = 0;
  let totalCatalogValueUsd = 0;
  let qualityBonusSum = 0;
  let vocalBonusSum = 0;
  let mixBonusSum = 0;
  let masterBonusSum = 0;
  let arrangementBonusSum = 0;
  let micCount = 0;

  for (const item of list) {
    const meta = inferStudioGearMetadata(item);
    const val = Math.max(0, Number(item.estimatedValueUsd) || 0);
    totalCatalogValueUsd += val;
    const enriched = {
      ...item,
      resolvedSlot: meta.slotType,
      resolvedQuality: meta.audioQualityBonus,
      resolvedMix: meta.mixBonus,
      resolvedMaster: meta.masterBonus,
      resolvedArrangement: meta.arrangementBonus,
    };
    if (meta.isEquipped) {
      equippedItems.push(enriched);
      equippedValueUsd += val;
      qualityBonusSum += meta.audioQualityBonus;
      if (meta.slotType === 'mic') {
        micCount += 1;
        vocalBonusSum += meta.audioQualityBonus + 4;
      } else if (meta.slotType === 'acoustic') {
        vocalBonusSum += Math.round(meta.audioQualityBonus * 0.6);
      }
      mixBonusSum += meta.mixBonus;
      masterBonusSum += meta.masterBonus;
      arrangementBonusSum += meta.arrangementBonus;
    } else {
      unequippedItems.push(enriched);
    }
  }

  const audioQualityScore = Math.min(100, 48 + qualityBonusSum);
  const vocalClarityScore = Math.min(100, 45 + vocalBonusSum);
  const mixScore = Math.min(100, 45 + mixBonusSum);
  const masterScore = Math.min(100, 44 + masterBonusSum);
  const arrangementScore = Math.min(100, 46 + arrangementBonusSum);

  const tierLabel =
    audioQualityScore >= 92
      ? 'Flagship Grammy Studio'
      : audioQualityScore >= 82
        ? 'Major Label Studio'
        : audioQualityScore >= 70
          ? 'Pro Commercial Studio'
          : audioQualityScore >= 58
            ? 'Indie Recording Booth'
            : 'Home Demo Setup';

  return {
    studioName: economy.studioName?.trim() || 'Phòng thu Studio riêng',
    equippedItems,
    unequippedItems,
    equippedCount: equippedItems.length,
    micCount,
    studioValueUsd: Number(equippedValueUsd.toFixed(2)),
    totalCatalogValueUsd: Number(totalCatalogValueUsd.toFixed(2)),
    audioQualityScore,
    vocalClarityScore,
    mixScore,
    masterScore,
    arrangementScore,
    tierLabel,
  };
}

export function toggleStudioEquipmentEquipped(
  economy: ShowbizEconomyState,
  itemId: string,
  forceEquipped?: boolean,
): ShowbizEconomyState {
  const list = economy.equipmentCatalog || [];
  return {
    ...economy,
    equipmentCatalog: list.map((item) => {
      if (item.id !== itemId) return item;
      const meta = inferStudioGearMetadata(item);
      const nextEquipped =
        typeof forceEquipped === 'boolean' ? forceEquipped : !meta.isEquipped;
      return {
        ...item,
        slotType: meta.slotType,
        audioQualityBonus: meta.audioQualityBonus,
        mixBonus: meta.mixBonus,
        masterBonus: meta.masterBonus,
        arrangementBonus: meta.arrangementBonus,
        equippedInStudio: nextEquipped,
      };
    }),
  };
}

export function renameShowbizStudio(
  economy: ShowbizEconomyState,
  studioName: string,
): ShowbizEconomyState {
  const clean = studioName.trim().slice(0, 72);
  return {
    ...economy,
    studioName: clean || 'Phòng thu Studio riêng',
  };
}

function buildSafeWavFileName(title: string): string {
  const ascii = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 44);
  return `${ascii || 'Studio_Track'}_Master.wav`;
}

export function formatStudioDurationLabel(durationMinutes: number): string {
  const mins = Math.max(5, Math.round(durationMinutes));
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hrs <= 0) return `${rem} phút`;
  if (rem === 0) return `${hrs} giờ`;
  return `${hrs} giờ ${rem} phút`;
}

export function computeWavQualityFromStages(
  baseStudioQuality: number,
  mixStatus: 'raw' | 'mixed',
  masterStatus: 'unmastered' | 'mastered',
  arrangementStatus: 'draft' | 'arranged',
): number {
  let score = Math.max(40, Math.min(92, Math.round(baseStudioQuality * 0.88)));
  if (arrangementStatus === 'arranged') score += 5;
  if (mixStatus === 'mixed') score += 6;
  if (masterStatus === 'mastered') score += 7;
  return Math.min(100, Math.max(40, score));
}

export function createShowbizStudioWavFile(
  economy: ShowbizEconomyState,
  input: {
    title: string;
    genre: string;
    lyrics: string;
    lyricBarPresetId?: ShowbizLyricBarPresetId;
    lyricBarFocusText?: string;
    durationMinutes: number;
    storyTimeLabel?: string;
    mixStatus?: 'raw' | 'mixed';
    masterStatus?: 'unmastered' | 'mastered';
    arrangementStatus?: 'draft' | 'arranged';
    arrangementNote?: string;
    coverAvatarData?: string;
    coverThumbData?: string;
    coverDescription?: string;
    featuringArtist?: string;
    featuringRole?: string;
    linkedContractId?: string;
    bridgedToStory?: boolean;
  },
): { ok: true; wavFile: ShowbizStudioWavFile; nextEconomy: ShowbizEconomyState } | { ok: false; error: string } {
  const title = input.title.trim().slice(0, 100);
  if (!title) {
    return { ok: false, error: 'Hãy nhập tên bản thu âm.' };
  }
  const metrics = computeShowbizStudioMetrics(economy);
  const mixStatus = input.mixStatus === 'mixed' ? 'mixed' : 'raw';
  const masterStatus = input.masterStatus === 'mastered' ? 'mastered' : 'unmastered';
  const arrangementStatus = input.arrangementStatus === 'arranged' ? 'arranged' : 'draft';
  const durationMinutes = Math.min(1440, Math.max(15, Math.round(input.durationMinutes || 120)));
  const audioQualityScore = computeWavQualityFromStages(
    metrics.audioQualityScore,
    mixStatus,
    masterStatus,
    arrangementStatus,
  );
  const now = Date.now();
  const wavFile: ShowbizStudioWavFile = {
    id: `wav_${now}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    fileName: buildSafeWavFileName(title),
    genre: input.genre.trim().slice(0, 48) || 'Pop / R&B',
    lyrics: input.lyrics.trim().slice(0, 24000),
    ...(input.lyricBarPresetId ? { lyricBarPresetId: input.lyricBarPresetId } : {}),
    ...(input.lyricBarFocusText?.trim()
      ? { lyricBarFocusText: input.lyricBarFocusText.trim().slice(0, 600) }
      : {}),
    durationMinutes,
    durationLabel: formatStudioDurationLabel(durationMinutes),
    recordedAt: now,
    ...(input.storyTimeLabel?.trim()
      ? { storyTimeLabel: input.storyTimeLabel.trim().slice(0, 48) }
      : {}),
    audioQualityScore,
    mixStatus,
    masterStatus,
    arrangementStatus,
    ...(input.arrangementNote?.trim()
      ? { arrangementNote: input.arrangementNote.trim().slice(0, 220) }
      : {}),
    studioNameSnapshot: metrics.studioName,
    studioValueAtRecordUsd: metrics.studioValueUsd,
    equippedGearNames: metrics.equippedItems.map((g) => g.name).slice(0, 8),
    ...(input.coverAvatarData?.trim()
      ? { coverAvatarData: input.coverAvatarData.trim() }
      : {}),
    ...(input.coverThumbData?.trim()
      ? { coverThumbData: input.coverThumbData.trim() }
      : {}),
    ...(input.coverDescription?.trim()
      ? { coverDescription: input.coverDescription.trim().slice(0, 420) }
      : {}),
    ...(input.featuringArtist?.trim()
      ? { featuringArtist: input.featuringArtist.trim().slice(0, 80) }
      : {}),
    ...(input.featuringRole?.trim()
      ? { featuringRole: input.featuringRole.trim().slice(0, 140) }
      : {}),
    ...(input.linkedContractId?.trim()
      ? { linkedContractId: input.linkedContractId.trim().slice(0, 64) }
      : {}),
    ...(input.bridgedToStory ? { bridgedToStory: true } : {}),
  };

  return {
    ok: true,
    wavFile,
    nextEconomy: {
      ...economy,
      studioWavFiles: [wavFile, ...(economy.studioWavFiles || [])].slice(0, 60),
    },
  };
}

export function updateShowbizStudioWavFile(
  economy: ShowbizEconomyState,
  wavId: string,
  patch: Partial<
    Pick<
      ShowbizStudioWavFile,
      | 'title'
      | 'genre'
      | 'lyrics'
      | 'mixStatus'
      | 'masterStatus'
      | 'arrangementStatus'
      | 'arrangementNote'
      | 'coverAvatarData'
      | 'coverThumbData'
      | 'coverDescription'
      | 'featuringArtist'
      | 'featuringRole'
      | 'linkedContractId'
      | 'releasedToDistro'
      | 'releaseId'
      | 'bridgedToStory'
      | 'audioQualityScore'
    >
  >,
): ShowbizEconomyState {
  const metrics = computeShowbizStudioMetrics(economy);
  return {
    ...economy,
    studioWavFiles: (economy.studioWavFiles || []).map((wav) => {
      if (wav.id !== wavId) return wav;
      const nextMix = patch.mixStatus ?? wav.mixStatus;
      const nextMaster = patch.masterStatus ?? wav.masterStatus;
      const nextArr = patch.arrangementStatus ?? wav.arrangementStatus;
      const nextTitle = patch.title?.trim() ? patch.title.trim().slice(0, 100) : wav.title;
      const recomputedQuality =
        typeof patch.audioQualityScore === 'number' && Number.isFinite(patch.audioQualityScore)
          ? Math.min(100, Math.max(1, Math.round(patch.audioQualityScore)))
          : computeWavQualityFromStages(
              metrics.audioQualityScore,
              nextMix,
              nextMaster,
              nextArr,
            );
      return {
        ...wav,
        ...patch,
        title: nextTitle,
        fileName: patch.title?.trim() ? buildSafeWavFileName(nextTitle) : wav.fileName,
        ...(typeof patch.lyrics === 'string' ? { lyrics: patch.lyrics.trim().slice(0, 24000) } : {}),
        mixStatus: nextMix,
        masterStatus: nextMaster,
        arrangementStatus: nextArr,
        audioQualityScore: recomputedQuality,
      };
    }),
  };
}

export function deleteShowbizStudioWavFile(
  economy: ShowbizEconomyState,
  wavId: string,
): ShowbizEconomyState {
  return {
    ...economy,
    studioWavFiles: (economy.studioWavFiles || []).filter((w) => w.id !== wavId),
  };
}

export function buyShowbizStudioEquipment(
  economy: ShowbizEconomyState,
  item: {
    name: string;
    category: PersonalStudioEquipmentItem['category'];
    priceUsd: number;
    note?: string;
    imageData?: string;
    slotType?: PersonalStudioEquipmentSlotType;
    equippedInStudio?: boolean;
    audioQualityBonus?: number;
    mixBonus?: number;
    masterBonus?: number;
    arrangementBonus?: number;
  },
  account: ShowbizBankAccountMode = 'personal',
): {
  ok: boolean;
  error?: string;
  nextEconomy?: ShowbizEconomyState;
  item?: PersonalStudioEquipmentItem;
  previousBalanceUsd?: number;
  remainingBalanceUsd?: number;
} {
  const cleanName = item.name.trim().slice(0, 96);
  if (!cleanName) {
    return { ok: false, error: 'Hãy nhập tên Studio, Thiết bị hoặc Catalog cần mua.' };
  }
  const price = Math.max(0, Number(Number(item.priceUsd).toFixed(2)) || 0);
  if (!Number.isFinite(price) || price <= 0) {
    return { ok: false, error: 'Giá mua phải lớn hơn $0 để trừ tiền ngân hàng.' };
  }
  const balance = Number(
    (account === 'company' ? economy.companyBalanceUsd : economy.personalBalanceUsd) || 0,
  );
  if (!Number.isFinite(balance) || balance < price) {
    return {
      ok: false,
      error: `Số dư ${account === 'company' ? 'Quỹ công ty' : 'TK Cá nhân'} không đủ (${formatUsd(balance)} < ${formatUsd(price)}).`,
    };
  }
  const now = Date.now();
  const baseItem: PersonalStudioEquipmentItem = {
    id: `eq_${now}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    category: item.category,
    estimatedValueUsd: price,
    ...(item.note?.trim() ? { note: item.note.trim().slice(0, 220) } : {}),
    ...(item.imageData?.trim() ? { imageData: item.imageData.trim() } : {}),
    ...(item.slotType ? { slotType: item.slotType } : {}),
    ...(item.audioQualityBonus ? { audioQualityBonus: item.audioQualityBonus } : {}),
    ...(item.mixBonus ? { mixBonus: item.mixBonus } : {}),
    ...(item.masterBonus ? { masterBonus: item.masterBonus } : {}),
    ...(item.arrangementBonus ? { arrangementBonus: item.arrangementBonus } : {}),
  };
  const inferred = inferStudioGearMetadata(baseItem);
  const nextItem: PersonalStudioEquipmentItem = {
    ...baseItem,
    slotType: inferred.slotType,
    audioQualityBonus: inferred.audioQualityBonus,
    mixBonus: inferred.mixBonus,
    masterBonus: inferred.masterBonus,
    arrangementBonus: inferred.arrangementBonus,
    // Mặc định đặt ở kho thiết bị để người dùng mở Phòng thu Studio lắp đặt (hoặc nhận cờ equippedInStudio nếu truyền vào)
    equippedInStudio:
      typeof item.equippedInStudio === 'boolean' ? item.equippedInStudio : false,
  };
  const remainingBalance = Math.max(0, Number((balance - price).toFixed(2)));
  const tx: ShowbizBankTransaction = {
    id: `sb_tx_eq_buy_${now}`,
    account,
    type: 'expense',
    title: `Mua Studio/Thiết bị: ${cleanName}`,
    // Bắt buộc lưu số âm (-price) để sao kê ghi nhận khoản CHI, không bao giờ cộng ngược
    amountUsd: -price,
    note: `Đã trừ ${formatUsd(price)} từ ${account === 'company' ? economy.companyName : 'Tài khoản cá nhân'} · Còn ${formatUsd(remainingBalance)}`,
    createdAt: now,
  };
  return {
    ok: true,
    item: nextItem,
    previousBalanceUsd: balance,
    remainingBalanceUsd: remainingBalance,
    nextEconomy: {
      ...economy,
      personalBalanceUsd:
        account === 'personal' ? remainingBalance : economy.personalBalanceUsd,
      companyBalanceUsd:
        account === 'company' ? remainingBalance : economy.companyBalanceUsd,
      equipmentCatalog: [nextItem, ...(economy.equipmentCatalog || [])].slice(0, 50),
      transactions: [tx, ...economy.transactions].slice(0, 120),
    },
  };
}

export function sellShowbizStudioEquipment(
  economy: ShowbizEconomyState,
  itemId: string,
  account: ShowbizBankAccountMode = 'personal',
): {
  ok: boolean;
  error?: string;
  nextEconomy?: ShowbizEconomyState;
  proceedsUsd?: number;
} {
  const list = economy.equipmentCatalog || [];
  const target = list.find((e) => e.id === itemId);
  if (!target) {
    return { ok: false, error: 'Không tìm thấy thiết bị/studio cần thanh lý.' };
  }
  const now = Date.now();
  const proceeds = Math.max(0, Number((target.estimatedValueUsd * 0.82).toFixed(2)));
  const tx: ShowbizBankTransaction = {
    id: `sb_tx_eq_sell_${now}`,
    account,
    type: 'income',
    title: `Thanh lý Studio/Thiết bị: ${target.name}`,
    amountUsd: proceeds,
    note: 'Thu hồi giá thị trường (~82%)',
    createdAt: now,
  };
  return {
    ok: true,
    proceedsUsd: proceeds,
    nextEconomy: {
      ...economy,
      personalBalanceUsd:
        account === 'personal'
          ? Number((economy.personalBalanceUsd + proceeds).toFixed(2))
          : economy.personalBalanceUsd,
      companyBalanceUsd:
        account === 'company'
          ? Number((economy.companyBalanceUsd + proceeds).toFixed(2))
          : economy.companyBalanceUsd,
      equipmentCatalog: list.filter((e) => e.id !== itemId),
      transactions: [tx, ...economy.transactions].slice(0, 120),
    },
  };
}

export function updateShowbizAssetImage(
  economy: ShowbizEconomyState,
  kind: 'realestate' | 'garage' | 'equipment',
  itemId: string,
  imageData?: string,
): ShowbizEconomyState {
  const cleanImg = imageData && imageData.trim() ? imageData.trim() : undefined;
  if (kind === 'realestate') {
    return {
      ...economy,
      realEstate: (economy.realEstate || []).map((p) => {
        if (p.id !== itemId) return p;
        const copy = { ...p };
        if (cleanImg) copy.imageData = cleanImg;
        else delete copy.imageData;
        return copy;
      }),
    };
  }
  if (kind === 'garage') {
    return {
      ...economy,
      garage: (economy.garage || []).map((v) => {
        if (v.id !== itemId) return v;
        const copy = { ...v };
        if (cleanImg) copy.imageData = cleanImg;
        else delete copy.imageData;
        return copy;
      }),
    };
  }
  return {
    ...economy,
    equipmentCatalog: (economy.equipmentCatalog || []).map((e) => {
      if (e.id !== itemId) return e;
      const copy = { ...e };
      if (cleanImg) copy.imageData = cleanImg;
      else delete copy.imageData;
      return copy;
    }),
  };
}

export function addPersonalEquipmentItem(
  economy: ShowbizEconomyState,
  item: {
    name: string;
    category: PersonalStudioEquipmentItem['category'];
    estimatedValueUsd: number;
    note?: string;
    imageData?: string;
  },
): ShowbizEconomyState {
  const now = Date.now();
  const nextItem: PersonalStudioEquipmentItem = {
    id: `eq_${now}_${Math.random().toString(36).slice(2, 6)}`,
    name: item.name.trim().slice(0, 96),
    category: item.category,
    estimatedValueUsd: Math.max(0, Number(item.estimatedValueUsd) || 0),
    ...(item.note?.trim() ? { note: item.note.trim().slice(0, 220) } : {}),
    ...(item.imageData?.trim() ? { imageData: item.imageData.trim() } : {}),
  };
  return {
    ...economy,
    equipmentCatalog: [nextItem, ...(economy.equipmentCatalog || [])].slice(0, 50),
  };
}

export function removePersonalEquipmentItem(
  economy: ShowbizEconomyState,
  itemId: string,
): ShowbizEconomyState {
  return {
    ...economy,
    equipmentCatalog: (economy.equipmentCatalog || []).filter(
      (item) => item.id !== itemId,
    ),
  };
}

// ============================================================================
// STORY-DRIVEN REFRESH FOR CHARTS & MARKET
// ============================================================================

function computeStorySentiment(
  state: ArkState,
  phone: ShowbizPhoneState,
): {
  showbizBoost: number;
  luxuryBoost: number;
  cryptoBias: number;
  summaryReason: string;
} {
  const signal = extractSanitizedRecentStorySignal(state, phone);
  const txt = signal.text;

  let showbizBoost = 0;
  let luxuryBoost = 0;
  let cryptoBias = 0;
  const reasons: string[] = [];

  if (/(concert|comeback|viral|trending|cháy vé|top 1|giải thưởng|hit mới|mv mới|bùng nổ)/i.test(txt)) {
    showbizBoost += 0.032;
    reasons.push('Hiệu ứng comeback / sự kiện showbiz tích cực');
  }
  if (/(scandal|phốt|tẩy chay|bóc phốt|kiện|khủng hoảng|tin đồn xấu)/i.test(txt)) {
    showbizBoost -= 0.038;
    reasons.push('Áp lực truyền thông & drama showbiz');
  }
  if (/(thời trang|đại sứ|thương hiệu|fashion week|luxury|ký hợp đồng|tài trợ)/i.test(txt)) {
    luxuryBoost += 0.025;
    showbizBoost += 0.012;
    reasons.push('Sức nóng từ hợp đồng thương hiệu & thời trang');
  }
  if (/(crypto|bitcoin|coin|đầu tư|cổ phiếu|chứng khoán|tăng mạnh|bắt đáy)/i.test(txt)) {
    cryptoBias += 0.028;
    reasons.push('Dòng tiền đầu tư & tài sản số sôi động');
  }

  const recentDramaPosts = (phone.posts || []).slice(0, 6).filter((p) => isShowbizDramaPost(p)).length;
  if (recentDramaPosts >= 2) {
    showbizBoost -= 0.014;
    if (reasons.length === 0) reasons.push('Dư luận MXH đang biến động mạnh');
  }

  return {
    showbizBoost,
    luxuryBoost,
    cryptoBias,
    summaryReason:
      reasons[0] || `Cập nhật nhịp thị trường theo đồng hồ truyện (${signal.clockSummary})`,
  };
}

export function refreshShowbizChartsAndMarket(
  state: ArkState,
  phone: ShowbizPhoneState,
  scope: 'all' | 'charts' | 'market' = 'all',
): ShowbizEconomyState {
  const now = Date.now();
  const base = ensureShowbizEconomyState(state, phone);
  const signal = extractSanitizedRecentStorySignal(state, phone);
  const sentiment = computeStorySentiment(state, phone);
  const storyCandidates = buildStoryChartCandidates(state, phone);

  const region = resolveShowbizRegion(state, phone);
  const regionMeta = getShowbizRegionMeta(region);

  const updateBoard = (
    board: ShowbizMusicChartBoard,
    current: ShowbizMusicChartEntry[],
  ): ShowbizMusicChartEntry[] => {
    const seed100 = buildRegionMusicChartTop100(board, region);
    const cutoffDaily =
      board === 'billboard'
        ? regionMeta.spotifyGlobal100CutoffDaily * 0.55
        : regionMeta.spotifyRegional100CutoffDaily;

    // Tự động lọc nghệ sĩ ngoại lai và tái cấu trúc đủ 100 vị trí chuẩn khu vực nếu bảng cũ lệch vùng/thiếu dòng
    const hasForeign = current.some(
      (e) =>
        !e.isStoryArtist &&
        isForeignCreatorForRegion(`${e.artist} ${e.title}`, region),
    );
    const baseEntries =
      !hasForeign &&
      current.length >= 100 &&
      current.some((e) => e.id.includes(`_${region}_`))
        ? current
        : seed100;

    const byId = new Map<string, ShowbizMusicChartEntry>();
    for (const entry of baseEntries) {
      if (
        !entry.isStoryArtist &&
        isForeignCreatorForRegion(`${entry.artist} ${entry.title}`, region)
      ) {
        continue;
      }
      byId.set(entry.id, { ...entry });
    }

    // Chỉ gộp nghệ sĩ/bài hát trong save nếu thực sự đạt ngưỡng stream của bảng & hợp khu vực (chống ưu tiên Main)
    for (const sc of storyCandidates) {
      if (sc.dailyStreams < cutoffDaily) continue;
      if (isForeignCreatorForRegion(`${sc.artist} ${sc.title}`, region)) continue;
      const id = `${board}_${sc.key}`;
      const existing = byId.get(id);
      if (existing) {
        existing.artist = sc.artist;
        existing.storyNote = sc.storyNote;
        existing.trendScore = Math.round(existing.trendScore * 0.55 + sc.score * 0.45);
      } else {
        byId.set(id, {
          id,
          board,
          rank: 100,
          prevRank: 100,
          peakRank: 100,
          weeksOnChart: 1,
          title: sc.title,
          artist: sc.artist,
          isStoryArtist: true,
          ...(sc.contactId ? { contactId: sc.contactId } : {}),
          streamsLabel:
            board === 'billboard'
              ? `${formatCompactCountDot(sc.dailyStreams * 7)} streams`
              : `${formatCompactCountDot(sc.dailyStreams)}/ngày`,
          trendScore: sc.score,
          storyNote: sc.storyNote,
        });
      }
    }

    const updated = Array.from(byId.values()).map((entry, idx) => {
      const seed = stableHash(`${entry.id}_${now}_${signal.turnCount}_${idx}`);
      const jitter = ((seed % 7) - 3) * 0.6;
      const storyBonus = entry.isStoryArtist ? sentiment.showbizBoost * 55 : 0;
      const nextScore = Math.max(
        32,
        Math.min(100, Math.round(entry.trendScore + jitter + storyBonus)),
      );
      return {
        ...entry,
        prevRank: entry.rank,
        trendScore: nextScore,
      };
    });

    updated.sort((a, b) => b.trendScore - a.trendScore);

    return updated.slice(0, 100).map((item, idx) => {
      const rank = idx + 1;
      return {
        ...item,
        rank,
        peakRank: Math.min(item.peakRank || rank, rank),
        weeksOnChart: item.weeksOnChart + (rank <= 20 && idx % 4 === 0 ? 1 : 0),
      };
    });
  };

  const nextBillboard =
    scope === 'market' ? base.billboard : updateBoard('billboard', base.billboard);
  const nextMelon =
    scope === 'market' ? base.melon : updateBoard('melon', base.melon);

  // Tính sức bật thực tế cho cổ phiếu thương hiệu của Main từ BXH, danh tiếng & hợp đồng đã ký/hoàn thành
  const brandContracts = base.contracts || [];
  const activeContracts = brandContracts.filter((c) => c.status === 'active');
  const completedContracts = brandContracts.filter((c) => c.status === 'completed');
  const activeContractValue = activeContracts.reduce(
    (s, c) => s + (c.totalValueUsd || 0),
    0,
  );
  const completedContractValue = completedContracts.reduce(
    (s, c) => s + (c.totalValueUsd || 0),
    0,
  );
  const mcProfileForStock = getShowbizMcProfile(state);
  const mcNameLower = mcProfileForStock.name.toLowerCase();
  const bestChartRank = [...nextBillboard, ...nextMelon]
    .filter(
      (e) =>
        e.isStoryArtist ||
        (mcNameLower.length >= 2 && e.artist.toLowerCase().includes(mcNameLower)),
    )
    .reduce((best, e) => Math.min(best, e.rank), 999);
  const chartMomentum =
    bestChartRank <= 5
      ? 0.042
      : bestChartRank <= 20
        ? 0.028
        : bestChartRank <= 50
          ? 0.016
          : bestChartRank <= 100
            ? 0.008
            : 0;
  const contractMomentum = Math.min(
    0.048,
    activeContracts.length * 0.009 +
      completedContracts.length * 0.006 +
      (activeContractValue + completedContractValue >= 1_000_000
        ? 0.018
        : activeContractValue + completedContractValue >= 200_000
          ? 0.01
          : 0),
  );
  const followersNow = phone.creatorStats?.instaFollowers || 0;
  const listenersNow = phone.creatorStats?.spotifyMonthlyListeners || 0;
  const fameMomentum =
    followersNow >= 10_000_000 || listenersNow >= 10_000_000
      ? 0.02
      : followersNow >= 1_500_000 || listenersNow >= 2_000_000
        ? 0.012
        : followersNow >= 250_000
          ? 0.006
          : 0;

  const nextMarketAssets =
    scope === 'charts'
      ? base.marketAssets
      : base.marketAssets.map((asset, idx) => {
          const seedMeta = MARKET_ASSET_SEEDS.find((s) => s.id === asset.id);
          const vol = seedMeta?.volatility ?? (asset.kind === 'crypto' ? 0.065 : 0.048);
          const h = stableHash(`${asset.symbol}_${now}_${signal.dayKey}_${idx}`);
          const noise = (((h % 2001) / 1000) - 1) * vol; // -vol..+vol
          let bias = 0;
          if (asset.isStoryLinked) {
            // Cổ phiếu thương hiệu Main: biến động sát theo danh tiếng, thành tích BXH, hợp đồng và diễn biến truyện
            bias +=
              sentiment.showbizBoost * 0.9 +
              chartMomentum +
              contractMomentum +
              fameMomentum;
          } else if (/giải trí|concert|streaming|media/i.test(asset.sector)) {
            bias += sentiment.showbizBoost;
          }
          if (/thời trang/i.test(asset.sector)) {
            bias += sentiment.luxuryBoost;
          }
          if (asset.kind === 'crypto') {
            bias += sentiment.cryptoBias;
          }
          const deltaPct = Math.max(-0.14, Math.min(0.18, noise + bias));
          const prevPriceUsd = asset.priceUsd;
          const rawNext = Math.max(0.5, prevPriceUsd * (1 + deltaPct));
          const priceUsd = Number(rawNext.toFixed(rawNext >= 10 ? 2 : 2));
          const changePct = Number((((priceUsd - prevPriceUsd) / Math.max(0.01, prevPriceUsd)) * 100).toFixed(2));
          const history = [...(asset.history || [prevPriceUsd]).slice(-11), priceUsd];

          let storyDriver = asset.storyDriver;
          if (asset.isStoryLinked) {
            const driverParts: string[] = [];
            if (bestChartRank <= 100) driverParts.push(`BXH #${bestChartRank}`);
            if (activeContracts.length > 0) {
              driverParts.push(`${activeContracts.length} HĐ hiệu lực`);
            }
            if (completedContracts.length > 0) {
              driverParts.push(`${completedContracts.length} HĐ hoàn tất`);
            }
            storyDriver =
              changePct >= 1.5
                ? `Tăng trưởng tích cực (${driverParts.join(' · ') || sentiment.summaryReason})`
                : changePct <= -1.5
                  ? `Điều chỉnh theo nhịp thị trường & dư luận`
                  : driverParts.length > 0
                    ? `Ổn định · ${driverParts.join(' · ')}`
                    : sentiment.summaryReason;
          } else if (Math.abs(changePct) >= 3.5) {
            storyDriver =
              changePct > 0
                ? 'Lực mua bứt phá phiên gần nhất'
                : 'Áp lực chốt lời ngắn hạn';
          }

          return {
            ...asset,
            prevPriceUsd,
            priceUsd,
            changePct,
            history,
            ...(storyDriver ? { storyDriver } : {}),
          };
        });

  return {
    ...base,
    billboard: nextBillboard,
    melon: nextMelon,
    marketAssets: nextMarketAssets,
    ...(scope !== 'market'
      ? {
          lastChartRefreshAt: now,
          lastChartSummary: sentiment.summaryReason,
        }
      : {}),
    ...(scope !== 'charts'
      ? {
          lastMarketRefreshAt: now,
          lastMarketSummary: sentiment.summaryReason,
        }
      : {}),
    lastStorySyncTurnCount: signal.turnCount,
  };
}

export function addTrackToShowbizChart(
  economy: ShowbizEconomyState,
  input: {
    board: ShowbizMusicChartBoard;
    title: string;
    artist: string;
    storyNote?: string;
  },
): ShowbizEconomyState {
  const title = input.title.trim().slice(0, 84);
  const artist = input.artist.trim().slice(0, 64);
  if (!title || !artist) return economy;
  const now = Date.now();
  const list = input.board === 'billboard' ? economy.billboard : economy.melon;

  const entry: ShowbizMusicChartEntry = {
    id: `${input.board}_custom_${now}`,
    board: input.board,
    rank: 100,
    prevRank: 100,
    peakRank: 100,
    weeksOnChart: 1,
    title,
    artist,
    isStoryArtist: true,
    streamsLabel: input.board === 'billboard' ? '6,4M streams' : '180K/ngày',
    trendScore: 48,
    storyNote: input.storyNote?.trim() || 'Vừa đăng ký tranh hạng trên BXH 1–100',
  };

  const merged = [
    entry,
    ...list.filter(
      (e) =>
        !(
          e.title.toLowerCase() === title.toLowerCase() &&
          e.artist.toLowerCase() === artist.toLowerCase()
        ),
    ),
  ];
  merged.sort((a, b) => b.trendScore - a.trendScore);
  const ranked = merged.slice(0, 100).map((item, idx) => ({
    ...item,
    rank: idx + 1,
    peakRank: Math.min(item.peakRank || idx + 1, idx + 1),
  }));

  return {
    ...economy,
    ...(input.board === 'billboard' ? { billboard: ranked } : { melon: ranked }),
    lastChartRefreshAt: now,
    lastChartSummary: `"${title}" — ${artist} vừa ra mắt trên ${input.board === 'billboard' ? 'Billboard Hot 100' : 'Melon Top 100'}.`,
  };
}

// ============================================================================
// MARKET TRADING (SYNCED WITH BANK ACCOUNT)
// ============================================================================

export function executeShowbizMarketTrade(
  economy: ShowbizEconomyState,
  input: {
    assetId: string;
    side: 'buy' | 'sell';
    quantity: number;
    account: ShowbizBankAccountMode;
  },
): { ok: true; nextEconomy: ShowbizEconomyState; message: string } | { ok: false; error: string } {
  const asset = economy.marketAssets.find((a) => a.id === input.assetId);
  if (!asset) return { ok: false, error: 'Không tìm thấy mã tài sản này.' };
  const qty = Number(input.quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    return { ok: false, error: 'Số lượng giao dịch phải lớn hơn 0.' };
  }

  const now = Date.now();
  const totalUsd = Number((qty * asset.priceUsd).toFixed(2));
  const accountBalance =
    input.account === 'company'
      ? economy.companyBalanceUsd
      : economy.personalBalanceUsd;

  const existingIdx = economy.holdings.findIndex((h) => h.assetId === asset.id);
  const existing = existingIdx >= 0 ? economy.holdings[existingIdx] : null;
  const nextHoldings: ShowbizPortfolioHolding[] = economy.holdings.map((h) => ({ ...h }));

  let nextPersonal = economy.personalBalanceUsd;
  let nextCompany = economy.companyBalanceUsd;
  let tx: ShowbizBankTransaction;

  if (input.side === 'buy') {
    if (totalUsd > accountBalance + 0.01) {
      return {
        ok: false,
        error: `Số dư tài khoản ${input.account === 'company' ? 'Công ty' : 'Cá nhân'} không đủ (${formatUsd(accountBalance)}).`,
      };
    }
    if (input.account === 'company') {
      nextCompany = Number((nextCompany - totalUsd).toFixed(2));
    } else {
      nextPersonal = Number((nextPersonal - totalUsd).toFixed(2));
    }

    if (existing) {
      const combinedQty = Number((existing.quantity + qty).toFixed(6));
      const weightedAvg =
        (existing.quantity * existing.avgCostUsd + qty * asset.priceUsd) /
        combinedQty;
      nextHoldings[existingIdx] = {
        ...existing,
        quantity: combinedQty,
        avgCostUsd: Number(weightedAvg.toFixed(4)),
        updatedAt: now,
      };
    } else {
      nextHoldings.unshift({
        assetId: asset.id,
        symbol: asset.symbol,
        quantity: Number(qty.toFixed(6)),
        avgCostUsd: asset.priceUsd,
        updatedAt: now,
      });
    }

    tx = {
      id: `sb_tx_buy_${asset.symbol}_${now}`,
      account: input.account,
      type: 'trade_buy',
      title: `Mua ${qty} ${asset.symbol} (${asset.name})`,
      amountUsd: -totalUsd,
      note: `Khớp lệnh tại ${formatUsd(asset.priceUsd)} / đơn vị`,
      createdAt: now,
    };

    return {
      ok: true,
      nextEconomy: {
        ...economy,
        holdings: nextHoldings,
        personalBalanceUsd: nextPersonal,
        companyBalanceUsd: nextCompany,
        transactions: [tx, ...economy.transactions].slice(0, 120),
      },
      message: `Đã mua ${qty} ${asset.symbol} với tổng giá trị ${formatUsd(totalUsd)}.`,
    };
  }

  // SELL
  if (!existing || existing.quantity < qty - 1e-6) {
    return {
      ok: false,
      error: `Bạn đang nắm ${existing ? existing.quantity : 0} ${asset.symbol}, không đủ để bán ${qty}.`,
    };
  }

  const remaining = Number((existing.quantity - qty).toFixed(6));
  if (remaining <= 1e-5) {
    nextHoldings.splice(existingIdx, 1);
  } else {
    nextHoldings[existingIdx] = {
      ...existing,
      quantity: remaining,
      updatedAt: now,
    };
  }

  if (input.account === 'company') {
    nextCompany = Number((nextCompany + totalUsd).toFixed(2));
  } else {
    nextPersonal = Number((nextPersonal + totalUsd).toFixed(2));
  }

  const realizedPnl = Number(((asset.priceUsd - existing.avgCostUsd) * qty).toFixed(2));
  tx = {
    id: `sb_tx_sell_${asset.symbol}_${now}`,
    account: input.account,
    type: 'trade_sell',
    title: `Bán ${qty} ${asset.symbol} (${asset.name})`,
    amountUsd: totalUsd,
    note: `Khớp lệnh ${formatUsd(asset.priceUsd)} · Lãi/lỗ: ${formatUsd(realizedPnl, { signed: true })}`,
    createdAt: now,
  };

  return {
    ok: true,
    nextEconomy: {
      ...economy,
      holdings: nextHoldings,
      personalBalanceUsd: nextPersonal,
      companyBalanceUsd: nextCompany,
      transactions: [tx, ...economy.transactions].slice(0, 120),
    },
    message: `Đã bán ${qty} ${asset.symbol}, thu về ${formatUsd(totalUsd)} (${formatUsd(realizedPnl, { signed: true })}).`,
  };
}

// ============================================================================
// BANK & BUSINESS VENTURE OPERATIONS
// ============================================================================

export function launchShowbizBusinessVenture(
  economy: ShowbizEconomyState,
  input: {
    name: string;
    category: ShowbizBusinessCategory;
    account: ShowbizBankAccountMode;
    capitalUsd: number;
    monthlyYieldPct?: number;
    riskLevel?: 'low' | 'medium' | 'high';
  },
): { ok: true; nextEconomy: ShowbizEconomyState; venture: ShowbizBusinessVenture } | { ok: false; error: string } {
  const name = input.name.trim().slice(0, 84);
  if (!name) return { ok: false, error: 'Hãy nhập tên dự án hoặc thương hiệu kinh doanh.' };
  const capital = Number(input.capitalUsd);
  if (!Number.isFinite(capital) || capital < 1000) {
    return { ok: false, error: 'Vốn khởi tạo tối thiểu là $1,000.' };
  }

  const balance =
    input.account === 'company'
      ? economy.companyBalanceUsd
      : economy.personalBalanceUsd;
  if (capital > balance + 0.01) {
    return {
      ok: false,
      error: `Số dư tài khoản ${input.account === 'company' ? 'Công ty' : 'Cá nhân'} không đủ (${formatUsd(balance)}).`,
    };
  }

  const now = Date.now();
  const tpl = SHOWBIZ_BUSINESS_TEMPLATES.find((t) => t.category === input.category);
  const venture: ShowbizBusinessVenture = {
    id: `sb_biz_${now}`,
    name,
    category: input.category,
    account: input.account,
    investedUsd: Number(capital.toFixed(2)),
    valuationUsd: Number(capital.toFixed(2)),
    monthlyYieldPct: input.monthlyYieldPct ?? tpl?.defaultYieldPct ?? 12,
    riskLevel: input.riskLevel ?? tpl?.riskLevel ?? 'medium',
    status: 'active',
    cyclesSettled: 0,
    totalProfitUsd: 0,
    lastStoryImpact: 'Mới khởi chạy, sẵn sàng chốt dòng tiền kỳ đầu',
    createdAt: now,
    updatedAt: now,
  };

  const tx: ShowbizBankTransaction = {
    id: `sb_tx_biz_start_${now}`,
    account: input.account,
    type: 'business_invest',
    title: `Đầu tư dự án: ${name}`,
    amountUsd: -Number(capital.toFixed(2)),
    note: `${getBusinessCategoryLabel(input.category)} · Giải ngân vốn`,
    createdAt: now,
  };

  return {
    ok: true,
    venture,
    nextEconomy: {
      ...economy,
      personalBalanceUsd:
        input.account === 'personal'
          ? Number((economy.personalBalanceUsd - capital).toFixed(2))
          : economy.personalBalanceUsd,
      companyBalanceUsd:
        input.account === 'company'
          ? Number((economy.companyBalanceUsd - capital).toFixed(2))
          : economy.companyBalanceUsd,
      ventures: [venture, ...economy.ventures].slice(0, 30),
      transactions: [tx, ...economy.transactions].slice(0, 120),
    },
  };
}

export function settleShowbizBusinessCycle(
  state: ArkState,
  phone: ShowbizPhoneState,
  economy: ShowbizEconomyState,
  ventureId: string,
): { ok: true; nextEconomy: ShowbizEconomyState; netUsd: number; impactNote: string } | { ok: false; error: string } {
  const idx = economy.ventures.findIndex((v) => v.id === ventureId);
  if (idx < 0) return { ok: false, error: 'Không tìm thấy dự án kinh doanh.' };
  const venture = economy.ventures[idx];
  if (venture.status !== 'active') {
    return { ok: false, error: 'Dự án đang tạm dừng hoặc đã thoái vốn.' };
  }

  const now = Date.now();
  const sentiment = computeStorySentiment(state, phone);
  const h = stableHash(`${venture.id}_${venture.cyclesSettled}_${now}`);
  const spread =
    venture.riskLevel === 'high' ? 0.14 : venture.riskLevel === 'medium' ? 0.075 : 0.035;
  const randomShift = (((h % 2001) / 1000) - 0.92) * spread;

  // Story & chart synergy
  const hasTopChart =
    economy.billboard.some((e) => e.isStoryArtist && e.rank <= 10) ||
    economy.melon.some((e) => e.isStoryArtist && e.rank <= 10);
  const chartBonus =
    hasTopChart && (venture.category === 'music_project' || venture.category === 'live_event')
      ? 0.045
      : 0;
  const storyModifier =
    venture.category === 'fashion_brand'
      ? sentiment.luxuryBoost + sentiment.showbizBoost * 0.5
      : venture.category === 'venue_studio'
        ? sentiment.showbizBoost * 0.25
        : sentiment.showbizBoost;

  const effectiveRate = venture.monthlyYieldPct / 100 + randomShift + chartBonus + storyModifier;
  const netUsd = Number((venture.investedUsd * effectiveRate).toFixed(2));
  const nextValuation = Math.max(
    Math.round(venture.investedUsd * 0.4),
    Number((venture.valuationUsd + netUsd * 0.65).toFixed(2)),
  );

  const impactNote =
    netUsd >= 0
      ? chartBonus > 0
        ? 'Hiệu ứng Top 10 BXH đẩy doanh thu vượt kế hoạch'
        : sentiment.summaryReason
      : 'Chi phí vận hành tăng & thị trường chững nhẹ kỳ này';

  const updatedVenture: ShowbizBusinessVenture = {
    ...venture,
    valuationUsd: nextValuation,
    cyclesSettled: venture.cyclesSettled + 1,
    totalProfitUsd: Number((venture.totalProfitUsd + netUsd).toFixed(2)),
    lastCycleNetUsd: netUsd,
    lastStoryImpact: impactNote,
    updatedAt: now,
  };

  const nextVentures = [...economy.ventures];
  nextVentures[idx] = updatedVenture;

  const tx: ShowbizBankTransaction = {
    id: `sb_tx_biz_rev_${venture.id}_${now}`,
    account: venture.account,
    type: netUsd >= 0 ? 'business_profit' : 'expense',
    title: `Chốt kỳ #${updatedVenture.cyclesSettled}: ${venture.name}`,
    amountUsd: netUsd,
    note: impactNote,
    createdAt: now,
  };

  return {
    ok: true,
    netUsd,
    impactNote,
    nextEconomy: {
      ...economy,
      personalBalanceUsd:
        venture.account === 'personal'
          ? Number((economy.personalBalanceUsd + netUsd).toFixed(2))
          : economy.personalBalanceUsd,
      companyBalanceUsd:
        venture.account === 'company'
          ? Number((economy.companyBalanceUsd + netUsd).toFixed(2))
          : economy.companyBalanceUsd,
      ventures: nextVentures,
      transactions: [tx, ...economy.transactions].slice(0, 120),
    },
  };
}

export function exitShowbizBusinessVenture(
  economy: ShowbizEconomyState,
  ventureId: string,
): { ok: true; nextEconomy: ShowbizEconomyState; payoutUsd: number } | { ok: false; error: string } {
  const idx = economy.ventures.findIndex((v) => v.id === ventureId);
  if (idx < 0) return { ok: false, error: 'Không tìm thấy dự án.' };
  const venture = economy.ventures[idx];
  if (venture.status === 'exited') {
    return { ok: false, error: 'Dự án này đã thoái vốn trước đó.' };
  }

  const now = Date.now();
  const payoutUsd = Number(venture.valuationUsd.toFixed(2));
  const nextVentures = [...economy.ventures];
  nextVentures[idx] = {
    ...venture,
    status: 'exited',
    lastStoryImpact: `Đã thoái vốn / chuyển nhượng thu về ${formatUsd(payoutUsd)}`,
    updatedAt: now,
  };

  const tx: ShowbizBankTransaction = {
    id: `sb_tx_biz_exit_${venture.id}_${now}`,
    account: venture.account,
    type: 'business_profit',
    title: `Thoái vốn dự án: ${venture.name}`,
    amountUsd: payoutUsd,
    note: `Thu hồi định giá ${formatUsd(payoutUsd)} (vốn gốc ${formatUsd(venture.investedUsd)})`,
    createdAt: now,
  };

  return {
    ok: true,
    payoutUsd,
    nextEconomy: {
      ...economy,
      personalBalanceUsd:
        venture.account === 'personal'
          ? Number((economy.personalBalanceUsd + payoutUsd).toFixed(2))
          : economy.personalBalanceUsd,
      companyBalanceUsd:
        venture.account === 'company'
          ? Number((economy.companyBalanceUsd + payoutUsd).toFixed(2))
          : economy.companyBalanceUsd,
      ventures: nextVentures,
      transactions: [tx, ...economy.transactions].slice(0, 120),
    },
  };
}

export function recordShowbizBankTransaction(
  economy: ShowbizEconomyState,
  input: {
    account: ShowbizBankAccountMode;
    direction: 'in' | 'out';
    amountUsd: number;
    title: string;
    note?: string;
    type?: ShowbizBankTransactionType;
  },
): { ok: true; nextEconomy: ShowbizEconomyState } | { ok: false; error: string } {
  const amount = Number(input.amountUsd);
  const title = input.title.trim().slice(0, 100);
  if (!title) return { ok: false, error: 'Hãy nhập nội dung giao dịch.' };
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: 'Số tiền phải lớn hơn 0.' };
  }

  const signed = input.direction === 'in' ? Number(amount.toFixed(2)) : -Number(amount.toFixed(2));
  const balance =
    input.account === 'company'
      ? economy.companyBalanceUsd
      : economy.personalBalanceUsd;
  if (signed < 0 && Math.abs(signed) > balance + 0.01) {
    return {
      ok: false,
      error: `Số dư tài khoản ${input.account === 'company' ? 'Công ty' : 'Cá nhân'} không đủ.`,
    };
  }

  const now = Date.now();
  const tx: ShowbizBankTransaction = {
    id: `sb_tx_manual_${now}`,
    account: input.account,
    type: input.type || (signed >= 0 ? 'income' : 'expense'),
    title,
    amountUsd: signed,
    ...(input.note?.trim() ? { note: input.note.trim().slice(0, 140) } : {}),
    createdAt: now,
  };

  return {
    ok: true,
    nextEconomy: {
      ...economy,
      personalBalanceUsd:
        input.account === 'personal'
          ? Number((economy.personalBalanceUsd + signed).toFixed(2))
          : economy.personalBalanceUsd,
      companyBalanceUsd:
        input.account === 'company'
          ? Number((economy.companyBalanceUsd + signed).toFixed(2))
          : economy.companyBalanceUsd,
      transactions: [tx, ...economy.transactions].slice(0, 120),
    },
  };
}

export function transferBetweenShowbizAccounts(
  economy: ShowbizEconomyState,
  from: ShowbizBankAccountMode,
  amountUsd: number,
): { ok: true; nextEconomy: ShowbizEconomyState } | { ok: false; error: string } {
  const amt = Number(amountUsd);
  if (!Number.isFinite(amt) || amt <= 0) {
    return { ok: false, error: 'Số tiền chuyển phải lớn hơn 0.' };
  }
  const sourceBal =
    from === 'company' ? economy.companyBalanceUsd : economy.personalBalanceUsd;
  if (amt > sourceBal + 0.01) {
    return { ok: false, error: 'Số dư tài khoản nguồn không đủ để chuyển.' };
  }
  const to: ShowbizBankAccountMode = from === 'personal' ? 'company' : 'personal';
  const now = Date.now();
  const outTx: ShowbizBankTransaction = {
    id: `sb_tx_xfr_out_${now}`,
    account: from,
    type: 'expense',
    title:
      from === 'personal'
        ? `Chuyển vốn sang ${economy.companyName}`
        : 'Rút cổ tức về Tài khoản cá nhân',
    amountUsd: -Number(amt.toFixed(2)),
    note: 'Chuyển khoản nội bộ',
    createdAt: now,
  };
  const inTx: ShowbizBankTransaction = {
    id: `sb_tx_xfr_in_${now + 1}`,
    account: to,
    type: 'income',
    title:
      to === 'company'
        ? 'Nhận bổ sung vốn từ Tài khoản cá nhân'
        : `Nhận chuyển khoản từ ${economy.companyName}`,
    amountUsd: Number(amt.toFixed(2)),
    note: 'Chuyển khoản nội bộ',
    createdAt: now + 1,
  };

  return {
    ok: true,
    nextEconomy: {
      ...economy,
      personalBalanceUsd: Number(
        (economy.personalBalanceUsd + (from === 'personal' ? -amt : amt)).toFixed(2),
      ),
      companyBalanceUsd: Number(
        (economy.companyBalanceUsd + (from === 'company' ? -amt : amt)).toFixed(2),
      ),
      transactions: [inTx, outTx, ...economy.transactions].slice(0, 120),
    },
  };
}

export function computeShowbizNetWorthSummary(economy: ShowbizEconomyState): {
  cashUsd: number;
  portfolioValueUsd: number;
  portfolioCostUsd: number;
  portfolioPnlUsd: number;
  businessEquityUsd: number;
  realEstateValueUsd: number;
  garageValueUsd: number;
  equipmentValueUsd: number;
  personalAssetsValueUsd: number;
  totalNetWorthUsd: number;
} {
  const cashUsd = Number(
    (economy.personalBalanceUsd + economy.companyBalanceUsd).toFixed(2),
  );
  const priceById = new Map(economy.marketAssets.map((a) => [a.id, a.priceUsd]));
  let portfolioValueUsd = 0;
  let portfolioCostUsd = 0;
  for (const h of economy.holdings) {
    const px = priceById.get(h.assetId) ?? h.avgCostUsd;
    portfolioValueUsd += h.quantity * px;
    portfolioCostUsd += h.quantity * h.avgCostUsd;
  }
  const businessEquityUsd = economy.ventures
    .filter((v) => v.status !== 'exited')
    .reduce((sum, v) => sum + v.valuationUsd, 0);

  const realEstateValueUsd = Number(
    (economy.realEstate || [])
      .reduce((sum, item) => sum + (Number(item.estimatedValueUsd) || 0), 0)
      .toFixed(2),
  );
  const garageValueUsd = Number(
    (economy.garage || [])
      .reduce((sum, item) => sum + (Number(item.estimatedValueUsd) || 0), 0)
      .toFixed(2),
  );
  const equipmentValueUsd = Number(
    (economy.equipmentCatalog || [])
      .reduce((sum, item) => sum + (Number(item.estimatedValueUsd) || 0), 0)
      .toFixed(2),
  );
  const personalAssetsValueUsd = Number(
    (realEstateValueUsd + garageValueUsd + equipmentValueUsd).toFixed(2),
  );

  portfolioValueUsd = Number(portfolioValueUsd.toFixed(2));
  portfolioCostUsd = Number(portfolioCostUsd.toFixed(2));
  const portfolioPnlUsd = Number((portfolioValueUsd - portfolioCostUsd).toFixed(2));
  const totalNetWorthUsd = Number(
    (cashUsd + portfolioValueUsd + businessEquityUsd + personalAssetsValueUsd).toFixed(2),
  );

  return {
    cashUsd,
    portfolioValueUsd,
    portfolioCostUsd,
    portfolioPnlUsd,
    businessEquityUsd: Number(businessEquityUsd.toFixed(2)),
    realEstateValueUsd,
    garageValueUsd,
    equipmentValueUsd,
    personalAssetsValueUsd,
    totalNetWorthUsd,
  };
}
