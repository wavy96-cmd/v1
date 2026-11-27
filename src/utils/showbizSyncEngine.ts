import type {
  ArkState,
  ShowbizAssistantUndoSnapshot,
  ShowbizBankTransaction,
  ShowbizCreatorStats,
  ShowbizDistributionRecord,
  ShowbizEconomyState,
  ShowbizMusicChartEntry,
  ShowbizMusicRelease,
  ShowbizNewsArticle,
  ShowbizPhonePost,
  ShowbizPhoneState,
} from '../types/ark';
import {
  ensureShowbizEconomyState,
  formatUsd,
  refreshShowbizChartsAndMarket,
} from './showbizEconomy';
import {
  formatCompactMediaCount,
  syncYoutubeSubLeaderboard,
} from './showbizMediaEngine';
import { getShowbizMcProfile } from './showbizPhone';
import {
  buildRegionSpotifyCharts,
  getShowbizRegionMeta,
  resolveShowbizRegion,
} from './showbizRegionEngine';

export interface ShowbizFullSyncResult {
  nextPhone: ShowbizPhoneState;
  summary: string;
  changes: string[];
  deltaRoyaltyUsd: number;
  syncedReleasesCount: number;
  newsAdded: number;
  postsAdded: number;
}

function normalizeMatchKey(text?: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function isMcChartEntry(
  entry: ShowbizMusicChartEntry,
  mcKeys: Set<string>,
  releaseTitleKeys: Set<string>,
): boolean {
  const artistKey = normalizeMatchKey(entry.artist);
  const titleKey = normalizeMatchKey(entry.title);
  if (entry.isStoryArtist && releaseTitleKeys.has(titleKey)) return true;
  for (const key of mcKeys) {
    if (!key) continue;
    if (artistKey === key || artistKey.includes(key) || key.includes(artistKey)) {
      return true;
    }
  }
  return false;
}

/**
 * Ước tính mốc tối thiểu thực tế của lượt stream Spotify & view YouTube tương ứng thứ hạng Billboard Hot 100
 */
function computeBillboardRankFloorMetrics(rank: number): {
  minSpotifyStreams: number;
  minDailyStreams: number;
  minYoutubeViews: number;
  rankRoyaltyBonusUsd: number;
  minMonthlyListeners: number;
  minYtSubsBoost: number;
  minIgBoost: number;
} {
  const clamped = Math.max(1, Math.min(100, Math.round(rank)));
  if (clamped === 1) {
    return {
      minSpotifyStreams: 24_500_000,
      minDailyStreams: 2_850_000,
      minYoutubeViews: 14_200_000,
      rankRoyaltyBonusUsd: 165_000,
      minMonthlyListeners: 14_500_000,
      minYtSubsBoost: 240_000,
      minIgBoost: 360_000,
    };
  }
  if (clamped <= 5) {
    return {
      minSpotifyStreams: 14_000_000 + (6 - clamped) * 1_800_000,
      minDailyStreams: 1_550_000 + (6 - clamped) * 220_000,
      minYoutubeViews: 8_200_000 + (6 - clamped) * 1_000_000,
      rankRoyaltyBonusUsd: 92_000 + (6 - clamped) * 12_500,
      minMonthlyListeners: 9_200_000 + (6 - clamped) * 900_000,
      minYtSubsBoost: 145_000,
      minIgBoost: 220_000,
    };
  }
  if (clamped <= 10) {
    return {
      minSpotifyStreams: 8_500_000 + (11 - clamped) * 950_000,
      minDailyStreams: 920_000 + (11 - clamped) * 110_000,
      minYoutubeViews: 5_000_000 + (11 - clamped) * 550_000,
      rankRoyaltyBonusUsd: 54_000 + (11 - clamped) * 6_500,
      minMonthlyListeners: 5_800_000 + (11 - clamped) * 550_000,
      minYtSubsBoost: 95_000,
      minIgBoost: 145_000,
    };
  }
  if (clamped <= 25) {
    const factor = 26 - clamped;
    return {
      minSpotifyStreams: 3_600_000 + factor * 290_000,
      minDailyStreams: 410_000 + factor * 30_000,
      minYoutubeViews: 2_200_000 + factor * 175_000,
      rankRoyaltyBonusUsd: 24_000 + factor * 1_800,
      minMonthlyListeners: 2_650_000 + factor * 185_000,
      minYtSubsBoost: 52_000,
      minIgBoost: 78_000,
    };
  }
  if (clamped <= 50) {
    const factor = 51 - clamped;
    return {
      minSpotifyStreams: 1_450_000 + factor * 82_000,
      minDailyStreams: 185_000 + factor * 8_500,
      minYoutubeViews: 920_000 + factor * 48_000,
      rankRoyaltyBonusUsd: 10_500 + factor * 520,
      minMonthlyListeners: 1_150_000 + factor * 56_000,
      minYtSubsBoost: 24_000,
      minIgBoost: 38_000,
    };
  }
  // Rank 51..100
  const factor = 101 - clamped;
  return {
    minSpotifyStreams: 420_000 + factor * 20_000,
    minDailyStreams: 58_000 + factor * 2_400,
    minYoutubeViews: 280_000 + factor * 12_500,
    rankRoyaltyBonusUsd: 3_600 + factor * 135,
    minMonthlyListeners: 390_000 + factor * 14_500,
    minYtSubsBoost: 9_500,
    minIgBoost: 15_000,
  };
}

export function computeCumulativeReleaseRoyaltyUsd(
  release: Pick<
    ShowbizMusicRelease,
    'spotifyStreams' | 'viewsCount' | 'billboardCurrentRank' | 'billboardPeakRank' | 'audioQualityScore'
  >,
): number {
  const streams = Math.max(0, Number(release.spotifyStreams) || 0);
  const views = Math.max(0, Number(release.viewsCount) || 0);
  const bestRank = release.billboardPeakRank || release.billboardCurrentRank;
  const bbBonus =
    bestRank && bestRank >= 1 && bestRank <= 100
      ? computeBillboardRankFloorMetrics(bestRank).rankRoyaltyBonusUsd
      : 0;
  const qualityMult =
    release.audioQualityScore && release.audioQualityScore >= 85
      ? 1.12
      : release.audioQualityScore && release.audioQualityScore >= 75
        ? 1.05
        : 1;
  // Spotify ~$0.0042/stream + YouTube ~$0.0024/view + radio/sync licensing bonus khi vào Billboard
  const raw = (streams * 0.0042 + views * 0.0024 + bbBonus) * qualityMult;
  return Number(Math.max(0, raw).toFixed(2));
}

function getBillboardMilestoneMeta(rank: number): {
  key: string;
  label: string;
  isBreaking: boolean;
} {
  if (rank === 1) {
    return { key: 'bb_no1', label: 'QUÁN QUÂN #1 BILLBOARD HOT 100', isBreaking: true };
  }
  if (rank <= 10) {
    return { key: 'bb_top10', label: `TOP 10 BILLBOARD (#${rank})`, isBreaking: true };
  }
  if (rank <= 40) {
    return { key: 'bb_top40', label: `TOP 40 BILLBOARD (#${rank})`, isBreaking: true };
  }
  return { key: 'bb_top100', label: `BILLBOARD HOT 100 (#${rank})`, isBreaking: false };
}

/**
 * Đồng bộ chéo toàn bộ hệ sinh thái Showbiz từ BXH Billboard / Regional / Spotify / YouTube:
 * - Cập nhật thứ hạng, lượt stream Spotify, view YouTube cho các ca khúc của Main.
 * - Tính lại doanh thu bản quyền thực tế (không còn bị kẹt mốc cũ như $991), đồng bộ sang Distro & giải ngân phần chênh lệch vào Ngân hàng.
 * - Cập nhật đồng bộ Creator Stats (Spotify Monthly Listeners, YouTube Subs, Insta Followers), Spotify Charts & YouTube Top 100.
 * - Tự sinh tin báo chí Showbiz & bài đăng MXH khi lọt/thăng hạng Billboard Top 100 (chống trùng mốc).
 */
export function syncShowbizEcosystemFull(
  state: ArkState,
  phone: ShowbizPhoneState,
  options?: {
    refreshCharts?: boolean;
    reason?: string;
  },
): ShowbizFullSyncResult {
  const now = Date.now();
  const mc = getShowbizMcProfile(state);
  const mcName = mc.name || mc.realName || 'Nghệ sĩ';
  const mcHandle = mc.handle || '@artist';
  const region = resolveShowbizRegion(state, phone);
  const regionMeta = getShowbizRegionMeta(region);

  const mcKeys = new Set<string>(
    [mc.name, mc.realName, mc.handle, phone.customDisplayName, phone.customHandle]
      .map((s) => normalizeMatchKey(s))
      .filter((s) => s.length >= 2),
  );

  let workingEconomy: ShowbizEconomyState = ensureShowbizEconomyState(state, phone);
  if (options?.refreshCharts) {
    workingEconomy = refreshShowbizChartsAndMarket(
      state,
      { ...phone, economy: workingEconomy },
      'charts',
    );
  }

  const existingReleases = Array.isArray(phone.musicReleases) ? phone.musicReleases : [];
  const releaseTitleKeys = new Set<string>(
    existingReleases.map((r) => normalizeMatchKey(r.title)).filter(Boolean),
  );

  const bbByTitle = new Map<string, ShowbizMusicChartEntry>();
  for (const entry of workingEconomy.billboard || []) {
    if (isMcChartEntry(entry, mcKeys, releaseTitleKeys)) {
      bbByTitle.set(normalizeMatchKey(entry.title), entry);
    }
  }
  const regionalByTitle = new Map<string, ShowbizMusicChartEntry>();
  for (const entry of workingEconomy.melon || []) {
    if (isMcChartEntry(entry, mcKeys, releaseTitleKeys)) {
      regionalByTitle.set(normalizeMatchKey(entry.title), entry);
    }
  }

  const changes: string[] = [];
  let totalDeltaRoyaltyUsd = 0;
  let syncedReleasesCount = 0;
  let bestRankAcrossReleases: number | null = null;
  let highestMonthlyListenersFloor = 0;
  let totalYtSubsBoost = 0;
  let totalIgBoost = 0;

  const newArticles: ShowbizNewsArticle[] = [];
  const newPosts: ShowbizPhonePost[] = [];
  const royaltyBreakdownNotes: string[] = [];

  const updatedReleases: ShowbizMusicRelease[] = existingReleases.map((rel) => {
    const titleKey = normalizeMatchKey(rel.title);
    const bbEntry = bbByTitle.get(titleKey);
    const regEntry = regionalByTitle.get(titleKey);

    const prevBbRank = rel.billboardCurrentRank;
    const currentBbRank = bbEntry?.rank ?? rel.billboardCurrentRank;
    const peakBbRank =
      currentBbRank && rel.billboardPeakRank
        ? Math.min(rel.billboardPeakRank, currentBbRank)
        : currentBbRank || rel.billboardPeakRank;

    let nextSpotifyStreams = Math.max(0, Number(rel.spotifyStreams) || 0);
    let nextDailyStreams = Math.max(0, Number(rel.spotifyDailyStreams) || 0);
    let nextViews = Math.max(0, Number(rel.viewsCount) || 0);
    let nextLikes = Math.max(0, Number(rel.likesCount) || 0);
    let nextShares = Math.max(0, Number(rel.sharesCount) || 0);
    const qualityMult =
      rel.audioQualityScore && rel.audioQualityScore >= 85
        ? 1.15
        : rel.audioQualityScore && rel.audioQualityScore >= 75
          ? 1.07
          : 1;

    const climbedRank =
      Boolean(currentBbRank && prevBbRank && currentBbRank < prevBbRank) ||
      Boolean(bbEntry && bbEntry.prevRank > bbEntry.rank);

    if (currentBbRank && currentBbRank >= 1 && currentBbRank <= 100) {
      if (bestRankAcrossReleases === null || currentBbRank < bestRankAcrossReleases) {
        bestRankAcrossReleases = currentBbRank;
      }
      const floor = computeBillboardRankFloorMetrics(currentBbRank);
      const climbBoost = climbedRank ? 1.16 : 1.0;

      nextSpotifyStreams = Math.max(
        nextSpotifyStreams,
        Math.round(floor.minSpotifyStreams * qualityMult * climbBoost),
      );
      nextDailyStreams = Math.max(
        nextDailyStreams,
        Math.round(floor.minDailyStreams * qualityMult * climbBoost),
      );
      nextViews = Math.max(
        nextViews,
        Math.round(floor.minYoutubeViews * qualityMult * climbBoost),
      );
      nextLikes = Math.max(nextLikes, Math.round(nextViews * 0.085));
      nextShares = Math.max(nextShares, Math.round(nextViews * 0.018));

      highestMonthlyListenersFloor = Math.max(
        highestMonthlyListenersFloor,
        Math.round(floor.minMonthlyListeners * qualityMult),
      );
      if (!prevBbRank || (prevBbRank && currentBbRank < prevBbRank)) {
        totalYtSubsBoost += Math.round(floor.minYtSubsBoost * 0.55);
        totalIgBoost += Math.round(floor.minIgBoost * 0.55);
      }
    } else if (regEntry && regEntry.rank >= 1 && regEntry.rank <= 100) {
      const regFactor = Math.max(1, 101 - regEntry.rank);
      nextSpotifyStreams = Math.max(
        nextSpotifyStreams,
        Math.round((160_000 + regFactor * 9_500) * qualityMult),
      );
      nextDailyStreams = Math.max(
        nextDailyStreams,
        Math.round((22_000 + regFactor * 1_100) * qualityMult),
      );
      nextViews = Math.max(
        nextViews,
        Math.round((110_000 + regFactor * 6_200) * qualityMult),
      );
      nextLikes = Math.max(nextLikes, Math.round(nextViews * 0.08));
    }

    const prevRoyaltyEarned = Math.max(0, Number(rel.royaltyEarnedUsd) || 0);
    const prevRoyaltyPaid = Math.max(
      0,
      Number(rel.royaltyPaidUsd ?? rel.royaltyEarnedUsd) || 0,
    );
    const computedRoyalty = computeCumulativeReleaseRoyaltyUsd({
      spotifyStreams: nextSpotifyStreams,
      viewsCount: nextViews,
      billboardCurrentRank: currentBbRank,
      billboardPeakRank: peakBbRank,
      audioQualityScore: rel.audioQualityScore,
    });
    const nextRoyaltyEarned = Math.max(prevRoyaltyEarned, computedRoyalty);
    const deltaRoyalty = Math.max(
      0,
      Number((nextRoyaltyEarned - prevRoyaltyPaid).toFixed(2)),
    );

    if (deltaRoyalty >= 1) {
      totalDeltaRoyaltyUsd = Number((totalDeltaRoyaltyUsd + deltaRoyalty).toFixed(2));
      royaltyBreakdownNotes.push(
        `"${rel.title}"${currentBbRank ? ` (#${currentBbRank} BB)` : ''}: +${formatUsd(deltaRoyalty)}`,
      );
    }

    const existingMilestones = new Set<string>(rel.syncedNewsMilestones || []);
    if (currentBbRank && currentBbRank >= 1 && currentBbRank <= 100) {
      const mMeta = getBillboardMilestoneMeta(currentBbRank);
      if (!existingMilestones.has(mMeta.key)) {
        existingMilestones.add(mMeta.key);
        const outlet =
          currentBbRank <= 10
            ? 'Billboard Global'
            : currentBbRank <= 40
              ? 'Rolling Stone'
              : 'Showbiz Daily';
        const articleId = `sb_news_bb_${rel.id}_${mMeta.key}_${now}`;
        newArticles.push({
          id: articleId,
          headline:
            currentBbRank === 1
              ? `${mcName} chính thức chiếm lĩnh #1 Billboard Hot 100 với "${rel.title}"`
              : `${mcName} đưa "${rel.title}" ${prevBbRank && prevBbRank > currentBbRank ? `thăng hạng mạnh lên #${currentBbRank}` : `lọt Top ${currentBbRank <= 10 ? 10 : currentBbRank <= 40 ? 40 : 100} (#${currentBbRank})`} Billboard Hot 100`,
          subheadline: `Doanh thu bản quyền đồng bộ đạt ${formatUsd(nextRoyaltyEarned)}, lượt stream Spotify chạm mốc ${formatCompactMediaCount(nextSpotifyStreams)} cùng ${formatCompactMediaCount(nextViews)} lượt xem YouTube.`,
          category: 'music',
          sourceOutlet: outlet,
          authorByline: 'Ban Âm Nhạc & BXH Quốc Tế',
          publishedLabel: 'Vừa cập nhật',
          readMinutes: 3,
          bodyParagraphs: [
            `Bảng xếp hạng Billboard Hot 100 vừa công bố cập nhật mới nhất: ca khúc "${rel.title}" của ${mcName} (${mcHandle}) chính thức ghi tên tại vị trí #${currentBbRank}${peakBbRank && peakBbRank < currentBbRank ? ` (Peak #${peakBbRank})` : ''}.`,
            `Đà bứt phá được thúc đẩy bởi ${formatCompactMediaCount(nextSpotifyStreams)} lượt stream trên Spotify (trung bình ${formatCompactMediaCount(nextDailyStreams)}/ngày) và ${formatCompactMediaCount(nextViews)} lượt xem trên YouTube.`,
            rel.audioQualityScore
              ? `Giới chuyên môn đánh giá cao chất lượng thu âm/mastering chuẩn phòng thu (${rel.audioQualityScore}/100 điểm) giúp bản thu giữ nhiệt ổn định trên các playlist lớn.`
              : `Cộng đồng người hâm mộ và các nhà phân phối âm nhạc đồng loạt ghi nhận mức doanh thu bản quyền tăng vọt lên ${formatUsd(nextRoyaltyEarned)}.`,
          ],
          relatedCharacters: [mcName],
          quoteHighlight: `"${rel.title}" lập dấu mốc ${mMeta.label} · ${formatCompactMediaCount(nextSpotifyStreams)} stream Spotify.`,
          viewsCount: Math.max(45_000, Math.round(nextDailyStreams * 0.25)),
          isBreaking: mMeta.isBreaking,
          createdAt: now,
        });

        newPosts.push({
          id: `sb_post_bb_${rel.id}_${mMeta.key}_${now}`,
          authorId: 'mc',
          authorName: mcName,
          authorHandle: mcHandle,
          authorRole: 'Nghệ sĩ chính',
          authorType: 'celebrity',
          verified: true,
          isMc: true,
          content: `🔥 "${rel.title}" chính thức đạt #${currentBbRank} Billboard Hot 100! ${formatCompactMediaCount(nextSpotifyStreams)} stream Spotify & ${formatCompactMediaCount(nextViews)} views YouTube — cảm ơn tất cả mọi người đã đồng hành! 🎶✨ #BillboardHot100 #${rel.title.replace(/[^a-zA-Z0-9]+/g, '')}`,
          hashtags: ['BillboardHot100', rel.title.replace(/[^a-zA-Z0-9]+/g, '') || 'NewMusic'],
          likes: Math.max(12_000, Math.round(nextLikes * 0.35)),
          likedByMc: true,
          shares: Math.max(1_200, Math.round(nextShares * 0.25)),
          comments: [
            {
              id: `sb_c_bb_${now}_1`,
              authorId: 'chart_data_official',
              authorName: 'Chart Data Official',
              authorHandle: '@chartdata',
              authorGroup: 'media',
              text: `Chúc mừng ${mcName}! "${rel.title}" đạt #${currentBbRank} Billboard Hot 100 với đà stream cực mạnh.`,
              createdAt: now,
            },
            {
              id: `sb_c_bb_${now}_2`,
              authorId: 'spotify_fans_club',
              authorName: 'Spotify Fans Club',
              authorHandle: '@musicstan_hq',
              authorGroup: 'fan',
              text: `Nghe đi nghe lại không chán luôn, xứng đáng Top 10! 🔥`,
              createdAt: now + 1,
            },
          ],
          createdAt: now,
        });
      }
    }

    const didChange =
      nextSpotifyStreams !== (rel.spotifyStreams || 0) ||
      nextViews !== rel.viewsCount ||
      nextRoyaltyEarned !== prevRoyaltyEarned ||
      currentBbRank !== prevBbRank;
    if (didChange) {
      syncedReleasesCount += 1;
      changes.push(
        `"${rel.title}": ${currentBbRank ? `Billboard #${currentBbRank}` : 'Catalog'} · Spotify ${formatCompactMediaCount(nextSpotifyStreams)} · YT ${formatCompactMediaCount(nextViews)} · Royalty ${formatUsd(prevRoyaltyEarned)} → ${formatUsd(nextRoyaltyEarned)}`,
      );
    }

    return {
      ...rel,
      spotifyStreams: nextSpotifyStreams,
      spotifyDailyStreams: nextDailyStreams,
      viewsCount: nextViews,
      likesCount: nextLikes,
      sharesCount: nextShares,
      royaltyEarnedUsd: nextRoyaltyEarned,
      royaltyPaidUsd: nextRoyaltyEarned,
      ...(currentBbRank ? { billboardCurrentRank: currentBbRank } : {}),
      ...(peakBbRank ? { billboardPeakRank: peakBbRank } : {}),
      ...(existingMilestones.size > 0
        ? { syncedNewsMilestones: Array.from(existingMilestones) }
        : {}),
      lastRefreshedAt: now,
    };
  });

  // Kiểm tra các ca khúc Main đã nằm trên Billboard nhưng chưa có trong musicReleases -> vẫn ghi nhận doanh thu đồng bộ nhẹ
  const releaseById = new Map(updatedReleases.map((r) => [r.id, r]));
  const releaseByTitle = new Map(
    updatedReleases.map((r) => [normalizeMatchKey(r.title), r]),
  );

  // Đồng bộ lịch sử Distro (distributionHistory) theo đúng royaltyEarnedUsd mới nhất (không kẹt ở $991)
  const existingDistHistory = Array.isArray(phone.distributionHistory)
    ? phone.distributionHistory
    : [];
  let distroUpdatedCount = 0;
  const updatedDistHistory: ShowbizDistributionRecord[] = existingDistHistory.map((rec) => {
    const matched =
      releaseById.get(rec.releaseId) || releaseByTitle.get(normalizeMatchKey(rec.title));
    if (!matched) return rec;
    const nextEst = Math.max(rec.estimatedRoyaltyUsd || 0, matched.royaltyEarnedUsd || 0);
    if (Math.abs(nextEst - (rec.estimatedRoyaltyUsd || 0)) >= 0.5) {
      distroUpdatedCount += 1;
    }
    return {
      ...rec,
      estimatedRoyaltyUsd: Number(nextEst.toFixed(2)),
    };
  });

  // Cộng phần chênh lệch royalty mới phát sinh vào Ngân hàng kèm sao kê minh bạch
  let nextTransactions: ShowbizBankTransaction[] = workingEconomy.transactions || [];
  let nextPersonalBalance = workingEconomy.personalBalanceUsd;
  if (totalDeltaRoyaltyUsd >= 1) {
    const prevBal = nextPersonalBalance;
    nextPersonalBalance = Number((nextPersonalBalance + totalDeltaRoyaltyUsd).toFixed(2));
    const royaltyTx: ShowbizBankTransaction = {
      id: `sb_tx_royalty_sync_${now}`,
      account: 'personal',
      type: 'income',
      title: `Giải ngân bản quyền nhạc & BXH Billboard (${royaltyBreakdownNotes.length} bài)`,
      amountUsd: totalDeltaRoyaltyUsd,
      note: royaltyBreakdownNotes.slice(0, 3).join(' · ').slice(0, 140),
      createdAt: now,
    };
    nextTransactions = [royaltyTx, ...nextTransactions].slice(0, 120);
    changes.push(
      `Ngân hàng (TK Cá nhân): ${formatUsd(prevBal)} → ${formatUsd(nextPersonalBalance)} (+${formatUsd(totalDeltaRoyaltyUsd)} bản quyền)`,
    );
  }

  // Đồng bộ Creator Stats (Spotify Monthly Listeners, YouTube Subs, Instagram Followers)
  const prevStats: ShowbizCreatorStats = phone.creatorStats || {
    instaFollowers: 25_000,
    youtubeSubscribers: 12_000,
    spotifyMonthlyListeners: 18_000,
  };
  const totalSpotifyStreamsAll = updatedReleases.reduce(
    (sum, r) => sum + (r.spotifyStreams || 0),
    0,
  );
  const nextMonthlyListeners = Math.max(
    prevStats.spotifyMonthlyListeners || 0,
    highestMonthlyListenersFloor,
    Math.round(totalSpotifyStreamsAll * 0.24),
  );
  const nextYoutubeSubs = Math.max(
    prevStats.youtubeSubscribers || 0,
    (prevStats.youtubeSubscribers || 0) + totalYtSubsBoost,
  );
  const nextInstaFollowers = Math.max(
    prevStats.instaFollowers || 0,
    (prevStats.instaFollowers || 0) + totalIgBoost,
  );

  if (
    nextMonthlyListeners !== (prevStats.spotifyMonthlyListeners || 0) ||
    nextYoutubeSubs !== (prevStats.youtubeSubscribers || 0) ||
    nextInstaFollowers !== (prevStats.instaFollowers || 0)
  ) {
    changes.push(
      `Chỉ số nghệ sĩ: Spotify ${formatCompactMediaCount(prevStats.spotifyMonthlyListeners || 0)} → ${formatCompactMediaCount(nextMonthlyListeners)} · YT ${formatCompactMediaCount(prevStats.youtubeSubscribers || 0)} → ${formatCompactMediaCount(nextYoutubeSubs)} · IG ${formatCompactMediaCount(prevStats.instaFollowers || 0)} → ${formatCompactMediaCount(nextInstaFollowers)}`,
    );
  }

  const nextCreatorStats: ShowbizCreatorStats = {
    ...prevStats,
    instaFollowers: nextInstaFollowers,
    instaDelta:
      nextInstaFollowers - (prevStats.instaFollowers || 0) || prevStats.instaDelta,
    youtubeSubscribers: nextYoutubeSubs,
    youtubeDelta:
      nextYoutubeSubs - (prevStats.youtubeSubscribers || 0) || prevStats.youtubeDelta,
    spotifyMonthlyListeners: nextMonthlyListeners,
    spotifyTotalStreams: Math.max(
      prevStats.spotifyTotalStreams || 0,
      totalSpotifyStreamsAll,
    ),
    activeRegion: region,
    lastSyncedAt: now,
  };

  // Đồng bộ lại các mục trên Billboard của Main để streamsLabel khớp đà thực tế
  const syncedBillboard = (workingEconomy.billboard || []).map((entry) => {
    const matched = releaseByTitle.get(normalizeMatchKey(entry.title));
    if (!matched || !isMcChartEntry(entry, mcKeys, releaseTitleKeys)) return entry;
    return {
      ...entry,
      streamsLabel: `${formatCompactMediaCount(matched.spotifyStreams || 0)} streams`,
    };
  });

  const summaryParts: string[] = [];
  if (bestRankAcrossReleases !== null) {
    summaryParts.push(`Billboard #${bestRankAcrossReleases}`);
  }
  if (syncedReleasesCount > 0) {
    summaryParts.push(`${syncedReleasesCount} bài đã đồng bộ`);
  }
  if (totalDeltaRoyaltyUsd >= 1) {
    summaryParts.push(`+${formatUsd(totalDeltaRoyaltyUsd)} bản quyền về Bank`);
  }
  if (distroUpdatedCount > 0) {
    summaryParts.push(`${distroUpdatedCount} bản ghi Distro`);
  }
  if (newArticles.length > 0) {
    summaryParts.push(`+${newArticles.length} tin báo chí`);
  }
  if (newPosts.length > 0) {
    summaryParts.push(`+${newPosts.length} bài MXH`);
  }
  const summary =
    summaryParts.length > 0
      ? summaryParts.join(' · ')
      : `Đã quét & đồng bộ toàn bộ hệ sinh thái ${regionMeta.shortLabel} (BXH, Distro, Spotify, YT, Báo chí, MXH, Bank).`;

  const nextEconomy: ShowbizEconomyState = {
    ...workingEconomy,
    billboard: syncedBillboard,
    personalBalanceUsd: nextPersonalBalance,
    transactions: nextTransactions,
    lastFullShowbizSyncAt: now,
    lastFullShowbizSyncSummary: summary,
  };

  const mergedNews =
    newArticles.length > 0
      ? [...newArticles, ...(phone.newsArticles || [])].slice(0, 60)
      : phone.newsArticles;
  const mergedPosts =
    newPosts.length > 0
      ? [...newPosts, ...(phone.posts || [])].slice(0, 80)
      : phone.posts;

  const intermediatePhone: ShowbizPhoneState = {
    ...phone,
    activeRegion: region,
    economy: nextEconomy,
    musicReleases: updatedReleases,
    distributionHistory: updatedDistHistory,
    creatorStats: nextCreatorStats,
    newsArticles: mergedNews,
    posts: mergedPosts,
    ...(newArticles.length > 0 ? { lastNewsUpdatedAt: now } : {}),
  };

  // Cập nhật lại YouTube Sub Leaderboard & Spotify Charts với dữ liệu mới nhất
  const ytSynced = syncYoutubeSubLeaderboard(state, intermediatePhone, {
    forceRebuildRegion: false,
  });
  const spCharts = buildRegionSpotifyCharts(state, {
    ...intermediatePhone,
    creatorStats: ytSynced.creatorStats,
  });

  const nextPhone: ShowbizPhoneState = {
    ...intermediatePhone,
    creatorStats: {
      ...ytSynced.creatorStats,
      spotifyMonthlyListeners: nextMonthlyListeners,
      spotifyTotalStreams: Math.max(
        ytSynced.creatorStats.spotifyTotalStreams || 0,
        totalSpotifyStreamsAll,
      ),
    },
    youtubeSubLeaderboard: ytSynced.leaderboard,
    spotifyCharts: spCharts,
    lastYoutubeBoardUpdatedAt: now,
    lastSpotifyUpdatedAt: now,
    lastSyncedAt: now,
  };

  return {
    nextPhone,
    summary,
    changes,
    deltaRoyaltyUsd: totalDeltaRoyaltyUsd,
    syncedReleasesCount,
    newsAdded: newArticles.length,
    postsAdded: newPosts.length,
  };
}

// ============================================================================
// FIX ASSISTANT SNAPSHOT & UNDO UTILITIES
// ============================================================================

export function createAssistantUndoSnapshot(
  phone: ShowbizPhoneState,
  label: string,
  diffs: string[],
): ShowbizAssistantUndoSnapshot {
  const now = Date.now();
  // Loại bỏ snapshot cũ & chat history để tránh đệ quy phình dung lượng
  const {
    assistantUndoSnapshot: _omitSnap,
    assistantChatHistory: _omitChat,
    ...restPhone
  } = phone;

  let snapshotJson = '{}';
  try {
    snapshotJson = JSON.stringify(restPhone);
    // Nếu ảnh base64 quá nặng (>1.2MB), lược bỏ trường ảnh phụ khi tạo snapshot nhưng giữ nguyên toàn bộ số liệu/state
    if (snapshotJson.length > 1_200_000) {
      const compactClone = {
        ...restPhone,
        artistAvatarUrls: undefined,
        customMcAvatarData: undefined,
        artistProfilePosts: undefined,
      };
      snapshotJson = JSON.stringify(compactClone);
    }
  } catch {
    snapshotJson = '{}';
  }

  return {
    id: `undo_${now}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: now,
    label: label.trim().slice(0, 120) || 'Can thiệp trực tiếp của Trợ lý',
    diffs: diffs.slice(0, 24),
    snapshotJson,
  };
}

export function restoreAssistantUndoSnapshot(
  currentPhone: ShowbizPhoneState,
):
  | {
      ok: true;
      restoredPhone: ShowbizPhoneState;
      snapshotLabel: string;
      restoredDiffs: string[];
    }
  | { ok: false; error: string } {
  const snap = currentPhone.assistantUndoSnapshot;
  if (!snap || !snap.snapshotJson) {
    return {
      ok: false,
      error: 'Hiện chưa có bản sao lưu (snapshot) nào trước lần sửa của Trợ lý để hoàn tác.',
    };
  }
  try {
    const parsed = JSON.parse(snap.snapshotJson) as Partial<ShowbizPhoneState>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Dữ liệu snapshot không hợp lệ.' };
    }
    const restoredPhone: ShowbizPhoneState = {
      ...currentPhone,
      ...parsed,
      // Giữ lại lịch sử chat trợ lý hiện tại & ảnh avatar nếu snapshot đã nén gọn
      assistantChatHistory: currentPhone.assistantChatHistory,
      artistAvatarUrls: parsed.artistAvatarUrls ?? currentPhone.artistAvatarUrls,
      customMcAvatarData: parsed.customMcAvatarData ?? currentPhone.customMcAvatarData,
      artistProfilePosts: parsed.artistProfilePosts ?? currentPhone.artistProfilePosts,
      // Xóa snapshot sau khi đã hoàn tác xong
      assistantUndoSnapshot: undefined,
    };
    return {
      ok: true,
      restoredPhone,
      snapshotLabel: snap.label,
      restoredDiffs: snap.diffs || [],
    };
  } catch {
    return { ok: false, error: 'Không thể giải mã snapshot để hoàn tác.' };
  }
}
