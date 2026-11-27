import type {
  ArkState,
  ShowbizAssistantUndoSnapshot,
  ShowbizBankTransaction,
  ShowbizCelebrityRelationshipRecord,
  ShowbizCelebrityRelationshipStatus,
  ShowbizCreatorStats,
  ShowbizDistributionRecord,
  ShowbizEconomyState,
  ShowbizMusicChartEntry,
  ShowbizMusicRelease,
  ShowbizNewsArticle,
  ShowbizPhoneComment,
  ShowbizPhonePost,
  ShowbizPhoneState,
  ShowbizRegionId,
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
import {
  formatInGameRelativeTime,
  getStoryClockStamp,
} from './storyClock';
import type { ShowbizPhoneToStoryEvent } from '../types/ark';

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
  const clockStamp = getStoryClockStamp(state.memory?.storyClock);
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
          publishedLabel: clockStamp.dateLabel,
          readMinutes: 3,
          bodyParagraphs: [
            `Bảng xếp hạng Billboard Hot 100 vừa công bố cập nhật mới nhất (${clockStamp.dateLabel}): ca khúc "${rel.title}" của ${mcName} (${mcHandle}) chính thức ghi tên tại vị trí #${currentBbRank}${peakBbRank && peakBbRank < currentBbRank ? ` (Peak #${peakBbRank})` : ''}.`,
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
          storyClockMinutes: clockStamp.clockMinutes,
          storyDateLabel: clockStamp.dateLabel,
          storyDayKey: clockStamp.dayKey,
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
          storyClockMinutes: clockStamp.clockMinutes,
          storyDateLabel: clockStamp.dateLabel,
          storyDayKey: clockStamp.dayKey,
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
    lastSyncedStoryDayKey: clockStamp.dayKey,
    lastSyncedStoryClockMinutes: clockStamp.clockMinutes,
    stateRevision: (phone.stateRevision || 0) + 1,
    ...(bestRankAcrossReleases !== null || totalDeltaRoyaltyUsd >= 1
      ? {
          recentPhoneToStoryEvents: appendPhoneToStoryEventsList(
            phone.recentPhoneToStoryEvents,
            {
              id: `p2s_bb_${clockStamp.dayKey}_${bestRankAcrossReleases ?? 0}_${Math.round(totalDeltaRoyaltyUsd)}`,
              kind: 'billboard',
              summary:
                bestRankAcrossReleases !== null
                  ? `BXH Billboard cập nhật (#${bestRankAcrossReleases})${totalDeltaRoyaltyUsd >= 1 ? `, giải ngân thêm ${formatUsd(totalDeltaRoyaltyUsd)} tiền bản quyền` : ''}.`
                  : `Đồng bộ doanh thu bản quyền âm nhạc +${formatUsd(totalDeltaRoyaltyUsd)} vào tài khoản.`,
              storyDateLabel: clockStamp.dateLabel,
              storyClockMinutes: clockStamp.clockMinutes,
              createdAt: now,
            },
          ),
        }
      : {}),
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
// 2-WAY SYNC: STORY <-> SHOWBIZ PHONE (24H DAY ROLLOVER & EVENT MIRRORING)
// ============================================================================

function appendPhoneToStoryEventsList(
  existing: ShowbizPhoneToStoryEvent[] | undefined,
  nextEvent: ShowbizPhoneToStoryEvent,
): ShowbizPhoneToStoryEvent[] {
  const prev = Array.isArray(existing) ? existing : [];
  const normSummary = nextEvent.summary.trim().toLowerCase();
  const filtered = prev.filter(
    (ev) => ev.id !== nextEvent.id && ev.summary.trim().toLowerCase() !== normSummary,
  );
  return [nextEvent, ...filtered].slice(0, 20);
}

/**
 * Ghi nhận sự kiện mới từ Showbiz Phone (ký/hoàn thành hợp đồng, thu âm .wav, phát hành Distro,
 * thăng hạng Billboard, đăng bài MXH/đọc báo, DM NPC) để phản ánh ngược về ngữ cảnh Cốt truyện chính.
 */
export function recordPhoneToStoryEvent(
  phone: ShowbizPhoneState,
  state: ArkState,
  payload: {
    kind: ShowbizPhoneToStoryEvent['kind'];
    summary: string;
    dedupKey?: string;
  },
): ShowbizPhoneState {
  const cleanSummary = payload.summary.trim().slice(0, 220);
  if (!cleanSummary) return phone;
  const clockStamp = getStoryClockStamp(state.memory?.storyClock);
  const now = Date.now();
  const ev: ShowbizPhoneToStoryEvent = {
    id:
      payload.dedupKey?.trim() ||
      `p2s_${payload.kind}_${clockStamp.dayKey}_${now.toString(36)}`,
    kind: payload.kind,
    summary: cleanSummary,
    storyDateLabel: clockStamp.dateLabel,
    storyClockMinutes: clockStamp.clockMinutes,
    createdAt: now,
  };
  return {
    ...phone,
    recentPhoneToStoryEvents: appendPhoneToStoryEventsList(
      phone.recentPhoneToStoryEvents,
      ev,
    ),
    stateRevision: (phone.stateRevision || 0) + 1,
  };
}

/**
 * Tự động phát hiện thay đổi quan trọng giữa prevPhone -> nextPhone (Phone -> Story)
 * để tạo bản ghi sự kiện đồng bộ ngược về ngữ cảnh cốt truyện mà không cần gọi tay ở mọi nút bấm.
 */
export function detectAndAttachPhoneToStoryEvents(
  prevPhone: ShowbizPhoneState,
  nextPhone: ShowbizPhoneState,
  state: ArkState,
): ShowbizPhoneState {
  let working = nextPhone;

  // 1. Hợp đồng vừa ký hoặc vừa hoàn thành
  const prevContracts = new Map(
    (prevPhone.economy?.contracts || []).map((c) => [c.id, c]),
  );
  for (const c of nextPhone.economy?.contracts || []) {
    const old = prevContracts.get(c.id);
    if (c.status === 'active' && old?.status !== 'active') {
      working = recordPhoneToStoryEvent(working, state, {
        kind: 'contract',
        dedupKey: `p2s_contract_sign_${c.id}`,
        summary: `Đã ký hợp đồng "${c.roleTitle}" với ${c.partnerName} (tổng giá trị ${formatUsd(c.totalValueUsd)}).`,
      });
    } else if (c.status === 'completed' && old?.status !== 'completed') {
      working = recordPhoneToStoryEvent(working, state, {
        kind: 'contract',
        dedupKey: `p2s_contract_done_${c.id}`,
        summary: `Hoàn tất hợp đồng "${c.roleTitle}" cùng ${c.partnerName} (đã thanh toán ${formatUsd(c.paidUsd || c.totalValueUsd)}).`,
      });
    }
  }

  // 2. File .wav mới thu âm trong Phòng thu Studio
  const prevWavIds = new Set(
    (prevPhone.economy?.studioWavFiles || []).map((w) => w.id),
  );
  for (const w of nextPhone.economy?.studioWavFiles || []) {
    if (!prevWavIds.has(w.id)) {
      working = recordPhoneToStoryEvent(working, state, {
        kind: 'studio',
        dedupKey: `p2s_wav_${w.id}`,
        summary: `Thu âm & xuất file "${w.fileName}" (${w.title}, chất lượng ${w.audioQualityScore}/100) tại Phòng thu Studio.`,
      });
    }
  }

  // 3. Nhạc mới phát hành lên Distro / Catalog
  const prevReleaseIds = new Set((prevPhone.musicReleases || []).map((r) => r.id));
  for (const rel of nextPhone.musicReleases || []) {
    if (!prevReleaseIds.has(rel.id)) {
      working = recordPhoneToStoryEvent(working, state, {
        kind: 'music',
        dedupKey: `p2s_rel_${rel.id}`,
        summary: `Phát hành sản phẩm âm nhạc "${rel.title}" (${rel.releaseType.toUpperCase()}, ${rel.genre}) lên ${rel.distributedPlatforms?.join(', ') || 'Distro'}.`,
      });
    }
  }

  // 4. Bài đăng MXH mới của Main
  const prevMcPostIds = new Set(
    (prevPhone.posts || []).filter((p) => p.isMc).map((p) => p.id),
  );
  for (const p of (nextPhone.posts || []).filter((post) => post.isMc).slice(0, 3)) {
    if (!prevMcPostIds.has(p.id)) {
      working = recordPhoneToStoryEvent(working, state, {
        kind: 'social',
        dedupKey: `p2s_post_${p.id}`,
        summary: `Main vừa đăng bài mới trên MXH: "${p.content.slice(0, 90)}${p.content.length > 90 ? '…' : ''}".`,
      });
    }
  }

  // 5. Tin nhắn DM mới gửi/nhận với NPC
  for (const [contactId, msgs] of Object.entries(nextPhone.dmThreads || {})) {
    const prevMsgs = prevPhone.dmThreads?.[contactId] || [];
    if (msgs.length > prevMsgs.length) {
      const latestMsg = msgs[msgs.length - 1];
      const contact = (nextPhone.contacts || []).find((c) => c.id === contactId);
      if (latestMsg && contact && !latestMsg.isSystemNotice) {
        working = recordPhoneToStoryEvent(working, state, {
          kind: 'dm',
          dedupKey: `p2s_dm_${contactId}_${latestMsg.id}`,
          summary: latestMsg.isMc
            ? `Main vừa nhắn DM cho ${contact.name}: "${latestMsg.text.slice(0, 80)}${latestMsg.text.length > 80 ? '…' : ''}".`
            : `${contact.name} vừa nhắn DM cho Main: "${latestMsg.text.slice(0, 80)}${latestMsg.text.length > 80 ? '…' : ''}".`,
        });
      }
    }
  }

  return working;
}

export interface ShowbizStoryClockSyncResult {
  nextPhone: ShowbizPhoneState;
  changed: boolean;
  dayRolledOver: boolean;
  addedNewsCount: number;
  addedPostsCount: number;
}

/**
 * Đồng bộ Truyện -> Showbiz Phone theo mốc đồng hồ trong game (storyClock), địa điểm & diễn biến:
 * - Khi cốt truyện bước sang ngày mới hoặc tua quá 24h:
 *   1) Neo lại nhãn thời gian thực tế cho bài MXH/báo chí cũ (chấm dứt nhãn "vài phút trước / 1 giờ trước" bị kẹt sang hôm sau).
 *   2) Tự tạo bản tin báo chí Showbiz & bài đăng MXH mới mang đúng ngày/giờ in-game hiện tại, phản ánh bối cảnh & trạng thái Main/BXH.
 * - Khi địa điểm hoặc trạng thái truyện thay đổi: cập nhật dấu mốc đồng bộ của Phone.
 */
export function syncShowbizPhoneWithStoryClockAndState(
  state: ArkState,
  phone: ShowbizPhoneState,
): ShowbizStoryClockSyncResult {
  const clock = state.memory?.storyClock;
  if (!clock || clock.enabled === false) {
    return {
      nextPhone: phone,
      changed: false,
      dayRolledOver: false,
      addedNewsCount: 0,
      addedPostsCount: 0,
    };
  }

  const curStamp = getStoryClockStamp(clock);
  const prevDayKey = phone.lastSyncedStoryDayKey;
  const prevClockMinutes = phone.lastSyncedStoryClockMinutes;
  const elapsedMinutes =
    typeof prevClockMinutes === 'number' && Number.isFinite(prevClockMinutes)
      ? curStamp.clockMinutes - prevClockMinutes
      : 0;

  const isFirstAnchor = !prevDayKey;
  const dayRolledOver =
    Boolean(prevDayKey && prevDayKey !== curStamp.dayKey) ||
    (typeof prevClockMinutes === 'number' && elapsedMinutes >= 24 * 60);

  // Tìm địa điểm hiện tại của Main từ characterStates
  const mc = getShowbizMcProfile(state);
  const mcKeys = new Set(
    [mc.name, mc.realName, state.player?.name]
      .map((s) => normalizeMatchKey(s))
      .filter((s) => s.length >= 2),
  );
  const mcCharState = (state.memory?.characterStates || []).find((cs) => {
    const k = normalizeMatchKey(cs.name);
    if (!k) return false;
    for (const mk of mcKeys) {
      if (k === mk || k.includes(mk) || mk.includes(k)) return true;
    }
    return false;
  });
  const currentLocation = mcCharState?.location?.trim() || phone.lastSyncedStoryLocation || '';
  const locationChanged =
    Boolean(currentLocation) && currentLocation !== (phone.lastSyncedStoryLocation || '');

  // Neo thời gian cho các bài cũ chưa có storyClockMinutes (dùng mốc trước khi qua ngày để không bị nhảy thành hôm nay)
  const anchorMinutesForLegacy =
    dayRolledOver && typeof prevClockMinutes === 'number'
      ? prevClockMinutes
      : curStamp.clockMinutes;
  const anchorDayKeyForLegacy =
    dayRolledOver && prevDayKey ? prevDayKey : curStamp.dayKey;

  let postsChanged = false;
  const normalizedPosts = (phone.posts || []).map((post) => {
    if (
      typeof post.storyClockMinutes === 'number' &&
      Number.isFinite(post.storyClockMinutes) &&
      post.storyDayKey
    ) {
      return post;
    }
    postsChanged = true;
    return {
      ...post,
      storyClockMinutes: post.storyClockMinutes ?? anchorMinutesForLegacy,
      storyDayKey: post.storyDayKey || anchorDayKeyForLegacy,
      storyDateLabel: post.storyDateLabel || (dayRolledOver && prevDayKey ? prevDayKey.split('-').reverse().join('/') : curStamp.dateLabel),
    };
  });

  let newsChanged = false;
  const normalizedNews = (phone.newsArticles || []).map((art) => {
    const hasClock =
      typeof art.storyClockMinutes === 'number' &&
      Number.isFinite(art.storyClockMinutes) &&
      Boolean(art.storyDayKey);
    const nextClockMin = art.storyClockMinutes ?? anchorMinutesForLegacy;
    const nextDayKey = art.storyDayKey || anchorDayKeyForLegacy;
    const nextDateLabel =
      art.storyDateLabel ||
      (dayRolledOver && prevDayKey
        ? prevDayKey.split('-').reverse().join('/')
        : curStamp.dateLabel);
    const refreshedPublishedLabel = formatInGameRelativeTime({
      itemClockMinutes: nextClockMin,
      itemDateLabel: nextDateLabel,
      itemDayKey: nextDayKey,
      currentClock: clock,
      fallbackRealTs: art.createdAt,
      fallbackLabel: art.publishedLabel,
    });
    if (hasClock && refreshedPublishedLabel === art.publishedLabel) {
      return art;
    }
    newsChanged = true;
    return {
      ...art,
      storyClockMinutes: nextClockMin,
      storyDayKey: nextDayKey,
      storyDateLabel: nextDateLabel,
      publishedLabel: refreshedPublishedLabel,
    };
  });

  // Nếu chưa sang ngày mới, chưa đổi địa điểm và không cần neo dữ liệu cũ -> return sớm
  if (!isFirstAnchor && !dayRolledOver && !locationChanged && !postsChanged && !newsChanged) {
    return {
      nextPhone: phone,
      changed: false,
      dayRolledOver: false,
      addedNewsCount: 0,
      addedPostsCount: 0,
    };
  }

  let nextPosts = normalizedPosts;
  let nextNews = normalizedNews;
  let addedNewsCount = 0;
  let addedPostsCount = 0;

  // Khi sang ngày mới trong truyện (hoặc nhảy >= 24h): sinh bản tin ngày mới & bài MXH ngày mới đúng mốc storyClock
  if (dayRolledOver) {
    const now = Date.now();
    const region = resolveShowbizRegion(state, phone);
    const regionMeta = getShowbizRegionMeta(region);
    const outlets = regionMeta.mediaOutlets;
    const primaryOutlet = outlets[0] || 'Showbiz Daily';
    const secondaryOutlet = outlets[1] || 'Billboard Global';
    const mcName = mc.name || mc.realName || 'Nghệ sĩ';
    const latestRel = (phone.musicReleases || [])[0];
    const activeContract = (phone.economy?.contracts || []).find(
      (c) => c.status === 'active',
    );
    const dailyNewsId = `sb_news_daily_${curStamp.dayKey}`;
    const alreadyHasDailyNews = nextNews.some((a) => a.id === dailyNewsId);

    if (!alreadyHasDailyNews) {
      const dailyArticles: ShowbizNewsArticle[] = [];
      if (latestRel && (latestRel.billboardCurrentRank || (latestRel.spotifyStreams || 0) >= 50_000)) {
        dailyArticles.push({
          id: dailyNewsId,
          headline: `Điểm tin ngày ${curStamp.dateStr}: "${latestRel.title}" của ${mcName} duy trì sức nóng tại ${regionMeta.shortLabel}`,
          subheadline: latestRel.billboardCurrentRank
            ? `Ca khúc đang giữ vị trí #${latestRel.billboardCurrentRank} Billboard Hot 100 cùng ${formatCompactMediaCount(latestRel.spotifyStreams || 0)} lượt stream Spotify.`
            : `Sản phẩm mới tiếp tục ghi nhận đà nghe ổn định với ${formatCompactMediaCount(latestRel.viewsCount || 0)} lượt xem và thảo luận tích cực.`,
          category: 'music',
          sourceOutlet: secondaryOutlet,
          authorByline: 'Bản tin Giải trí Sáng',
          publishedLabel: curStamp.dateLabel,
          readMinutes: 2,
          bodyParagraphs: [
            `Cập nhật sáng ${curStamp.dateStr} (${curStamp.shortTime}): bảng xếp hạng âm nhạc tại ${regionMeta.shortLabel} ghi nhận sức trụ hạng ổn định của "${latestRel.title}" do ${mcName} phát hành.`,
            activeContract
              ? `Song song mảng âm nhạc, giới truyền thông cũng chú ý tới lịch trình hợp tác giữa ${mcName} và ${activeContract.partnerName} trong chiến dịch "${activeContract.roleTitle}".`
              : `Nhiều playlist biên tập và diễn đàn người nghe tiếp tục đưa bản thu này vào danh sách gợi ý trong ngày.`,
          ],
          relatedCharacters: [mcName],
          quoteHighlight: `Bản tin ${curStamp.dateStr}: "${latestRel.title}" giữ nhiệt tốt trên các nền tảng số.`,
          viewsCount: Math.max(24_000, Math.round((latestRel.spotifyDailyStreams || 40_000) * 0.35)),
          isBreaking: Boolean(latestRel.billboardCurrentRank && latestRel.billboardCurrentRank <= 20),
          createdAt: now,
          storyClockMinutes: curStamp.clockMinutes,
          storyDateLabel: curStamp.dateLabel,
          storyDayKey: curStamp.dayKey,
        });
      } else {
        const hub = regionMeta.hubs[0] || regionMeta.shortLabel;
        dailyArticles.push({
          id: dailyNewsId,
          headline: `Bản tin Showbiz ${curStamp.dateStr}: Nhịp chuyển động mới tại ${hub}`,
          subheadline: `Các hãng đĩa, nhà mốt và nghệ sĩ tại ${regionMeta.shortLabel} đồng loạt khởi động lịch trình tuần mới.`,
          category: 'industry',
          sourceOutlet: primaryOutlet,
          authorByline: 'Ban Thời sự Giải trí',
          publishedLabel: curStamp.dateLabel,
          readMinutes: 2,
          bodyParagraphs: [
            `Bước sang ngày ${curStamp.dateStr}, các phòng thu lớn và trung tâm truyền thông tại ${hub} ghi nhận lịch làm việc dày đặc cho loạt dự án âm nhạc và thời trang mới.`,
            activeContract
              ? `Đáng chú ý trong danh sách chiến dịch đang triển khai có màn kết hợp giữa ${activeContract.partnerName} và ${mcName}.`
              : `Giới quan sát dự đoán tuần này sẽ có nhiều xáo trộn thú vị trên bảng xếp hạng streaming và mạng xã hội.`,
          ],
          relatedCharacters: activeContract ? [mcName, activeContract.partnerName] : [],
          viewsCount: 31_400,
          isBreaking: false,
          createdAt: now,
          storyClockMinutes: curStamp.clockMinutes,
          storyDateLabel: curStamp.dateLabel,
          storyDayKey: curStamp.dayKey,
        });
      }

      nextNews = [...dailyArticles, ...nextNews].slice(0, 40);
      addedNewsCount = dailyArticles.length;
    }

    const dailyPostId = `sb_post_daily_${curStamp.dayKey}`;
    const alreadyHasDailyPost = nextPosts.some((p) => p.id === dailyPostId);
    if (!alreadyHasDailyPost) {
      const dailyPost: ShowbizPhonePost = {
        id: dailyPostId,
        authorId: `media_daily_${region}`,
        authorName: primaryOutlet,
        authorHandle: `@${primaryOutlet.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'showbizdaily'}`,
        authorRole: `Trang tin ${regionMeta.shortLabel}`,
        authorType: 'media',
        verified: true,
        isMc: false,
        content: latestRel
          ? `📰 Điểm tin ngày mới (${curStamp.dateStr}): "${latestRel.title}" của ${mcName} vẫn giữ phong độ ổn định trên các BXH ${regionMeta.shortLabel}${latestRel.billboardCurrentRank ? ` (#${latestRel.billboardCurrentRank} Billboard)` : ''}. Bạn đang nghe bài nào hôm nay? 🎧`
          : `☀️ Điểm tin ngày mới (${curStamp.dateStr}) tại ${regionMeta.hubs[0] || regionMeta.shortLabel}: Lịch phát hành nhạc và sự kiện giải trí hôm nay đã chính thức lên sóng. #ShowbizDaily #${regionMeta.shortLabel.replace(/[^a-zA-Z0-9]+/g, '')}`,
        hashtags: ['ShowbizDaily', 'DailyUpdate'],
        likes: 4_200 + (curStamp.clockMinutes % 3_500),
        likedByMc: false,
        shares: 320,
        comments: [
          {
            id: `sb_cm_daily_${curStamp.dayKey}_1`,
            authorId: 'netizen_daily_1',
            authorName: 'Daily Music Radar',
            authorHandle: '@musicradar_feed',
            authorGroup: 'netizen',
            text: latestRel
              ? `Sáng ${curStamp.dateStr} mở playlist vẫn thấy "${latestRel.title}" lên đề xuất đầu tiên luôn 🔥`
              : `Hóng loạt tin tức và dự án mới trong ngày ${curStamp.dateStr} quá!`,
            createdAt: now,
          },
        ],
        createdAt: now,
        storyClockMinutes: curStamp.clockMinutes,
        storyDateLabel: curStamp.dateLabel,
        storyDayKey: curStamp.dayKey,
      };
      nextPosts = [dailyPost, ...nextPosts].slice(0, 80);
      addedPostsCount = 1;
    }
  }

  const nextPhone: ShowbizPhoneState = {
    ...phone,
    posts: nextPosts,
    newsArticles: nextNews,
    ...(addedNewsCount > 0 ? { lastNewsUpdatedAt: Date.now() } : {}),
    lastSyncedStoryDayKey: curStamp.dayKey,
    lastSyncedStoryClockMinutes: curStamp.clockMinutes,
    ...(currentLocation ? { lastSyncedStoryLocation: currentLocation } : {}),
    stateRevision: (phone.stateRevision || 0) + 1,
  };

  return {
    nextPhone,
    changed: true,
    dayRolledOver,
    addedNewsCount,
    addedPostsCount,
  };
}

// ============================================================================
// FIX ASSISTANT SNAPSHOT & UNDO UTILITIES (ROOT ARKSTATE + SHOWBIZ PHONE)
// ============================================================================

export interface RootStateUndoPatch {
  player?: ArkState['player'];
  world?: ArkState['world'];
  memory?: Pick<
    ArkState['memory'],
    'characterStates' | 'entries' | 'rollingSummary' | 'storyClock'
  >;
}

export function createAssistantUndoSnapshot(
  phone: ShowbizPhoneState,
  label: string,
  diffs: string[],
  rootState?: ArkState,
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

  let rootStateSnapshotJson: string | undefined;
  if (rootState) {
    try {
      const rootPatch: RootStateUndoPatch = {
        player: rootState.player,
        world: rootState.world,
        memory: {
          characterStates: rootState.memory?.characterStates || [],
          entries: rootState.memory?.entries || [],
          rollingSummary: rootState.memory?.rollingSummary,
          storyClock: rootState.memory?.storyClock,
        },
      };
      const serializedRoot = JSON.stringify(rootPatch);
      if (serializedRoot.length <= 550_000) {
        rootStateSnapshotJson = serializedRoot;
      }
    } catch {
      rootStateSnapshotJson = undefined;
    }
  }

  return {
    id: `undo_${now}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: now,
    label: label.trim().slice(0, 120) || 'Can thiệp trực tiếp của Trợ lý',
    diffs: diffs.slice(0, 24),
    snapshotJson,
    ...(rootStateSnapshotJson ? { rootStateSnapshotJson } : {}),
  };
}

export function restoreAssistantUndoSnapshot(
  currentPhone: ShowbizPhoneState,
):
  | {
      ok: true;
      restoredPhone: ShowbizPhoneState;
      restoredRootPatch?: RootStateUndoPatch;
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
    let restoredRootPatch: RootStateUndoPatch | undefined;
    if (snap.rootStateSnapshotJson) {
      try {
        const parsedRoot = JSON.parse(snap.rootStateSnapshotJson) as RootStateUndoPatch;
        if (parsedRoot && typeof parsedRoot === 'object') {
          restoredRootPatch = parsedRoot;
        }
      } catch {
        restoredRootPatch = undefined;
      }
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
      ...(restoredRootPatch ? { restoredRootPatch } : {}),
      snapshotLabel: snap.label,
      restoredDiffs: snap.diffs || [],
    };
  } catch {
    return { ok: false, error: 'Không thể giải mã snapshot để hoàn tác.' };
  }
}

// ============================================================================
// CHART / RELEASE SHARE TO PERSONAL SOCIAL PROFILE (SYNCED 2-WAY STORY <-> PHONE)
// ============================================================================

export interface ChartShareSocialPayload {
  title: string;
  artist: string;
  featuringArtist?: string;
  boardLabel: string;
  rank: number;
  peakRank?: number;
  streamsLabel: string;
  caption?: string;
  coverImage?: string;
  coverThumbData?: string;
  isMcTrack?: boolean;
}

export function createChartShareSocialPost(
  state: ArkState,
  phone: ShowbizPhoneState,
  payload: ChartShareSocialPayload,
): {
  nextPhone: ShowbizPhoneState;
  post: ShowbizPhonePost;
  eventSummary: string;
} {
  const now = Date.now();
  const mc = getShowbizMcProfile(state);
  const mcName = (phone.customDisplayName || mc.name || mc.realName || 'Main').trim();
  const mcHandle = (phone.customHandle || mc.handle || '@artist').trim();
  const clockStamp = getStoryClockStamp(state.memory?.storyClock);
  const featStr = payload.featuringArtist?.trim()
    ? ` (ft. ${payload.featuringArtist.trim()})`
    : '';
  const cleanCaption = (payload.caption || '').trim();
  const defaultThought = payload.isMcTrack
    ? `Cảm ơn mọi người đã đưa "${payload.title}"${featStr} lên hạng #${payload.rank} ${payload.boardLabel} (${payload.streamsLabel})! 🎶🔥`
    : `Đang nghe "${payload.title}"${featStr} — ${payload.artist} (#${payload.rank} ${payload.boardLabel} · ${payload.streamsLabel}) 🎧✨`;

  const chartCardFooter = `🏆 ${payload.boardLabel} #${payload.rank}${payload.peakRank ? ` (Peak #${payload.peakRank})` : ''} · ${payload.title}${featStr} — ${payload.artist} · ${payload.streamsLabel}`;
  const content = cleanCaption
    ? `${cleanCaption}\n\n${chartCardFooter}`
    : `${defaultThought}\n\n${chartCardFooter}`;

  const coverImg = payload.coverImage?.trim() || payload.coverThumbData?.trim() || undefined;
  const thumbImg = payload.coverThumbData?.trim() || (coverImg && coverImg.length <= 26_000 ? coverImg : undefined);

  const post: ShowbizPhonePost = {
    id: `sb_share_chart_${now}_${Math.random().toString(36).slice(2, 6)}`,
    authorId: 'mc',
    authorName: mcName,
    authorHandle: mcHandle,
    authorRole: 'Nghệ sĩ',
    authorType: 'celebrity',
    verified: true,
    isMc: true,
    content,
    ...(coverImg ? { imageData: coverImg } : {}),
    ...(thumbImg ? { coverThumbData: thumbImg } : {}),
    imageCaption: `${payload.boardLabel} #${payload.rank} · "${payload.title}"${featStr} (${payload.streamsLabel})`,
    hashtags: [
      payload.boardLabel.replace(/[^a-zA-Z0-9]+/g, '') || 'MusicChart',
      payload.title.replace(/[^a-zA-Z0-9]+/g, '').slice(0, 22) || 'NowPlaying',
      'Showbiz',
    ],
    likes: payload.isMcTrack ? 1_240 : 420,
    likedByMc: true,
    shares: payload.isMcTrack ? 185 : 36,
    comments: [],
    createdAt: now,
    ...(clockStamp
      ? {
          storyClockMinutes: clockStamp.clockMinutes,
          storyDateLabel: clockStamp.dateLabel,
          storyDayKey: clockStamp.dayKey,
        }
      : {}),
  };

  const eventSummary = `${mcName} vừa chia sẻ thành tích BXH ${payload.boardLabel} #${payload.rank} của "${payload.title}"${featStr} (${payload.streamsLabel}) lên trang cá nhân MXH${cleanCaption ? ` kèm chia sẻ: "${cleanCaption.slice(0, 90)}"` : ''}.`;
  const nextEvent: ShowbizPhoneToStoryEvent = {
    id: `p2s_share_${now}_${Math.random().toString(36).slice(2, 5)}`,
    kind: 'social',
    summary: eventSummary,
    ...(clockStamp
      ? {
          storyDateLabel: clockStamp.dateLabel,
          storyClockMinutes: clockStamp.clockMinutes,
        }
      : {}),
    createdAt: now,
  };

  const nextPhone: ShowbizPhoneState = {
    ...phone,
    posts: [post, ...(phone.posts || [])].slice(0, 90),
    recentPhoneToStoryEvents: [
      nextEvent,
      ...(phone.recentPhoneToStoryEvents || []),
    ].slice(0, 18),
    stateRevision: (phone.stateRevision || 0) + 1,
  };

  return { nextPhone, post, eventSummary };
}

// ============================================================================
// CELEBRITY / TOP ARTIST RELATIONSHIP, DATING, RUMOR & MARRIAGE ENGINE (MXH)
// ============================================================================

export interface CelebrityRelationshipStatusMeta {
  status: ShowbizCelebrityRelationshipStatus;
  shortLabel: string;
  fullLabel: string;
  badgeClass: string;
  compactTag: string;
}

export function getCelebrityRelationshipStatusMeta(
  status: ShowbizCelebrityRelationshipStatus,
): CelebrityRelationshipStatusMeta {
  switch (status) {
    case 'public_dating':
      return {
        status,
        shortLabel: 'Hẹn hò công khai',
        fullLabel: 'Đang hẹn hò công khai',
        badgeClass:
          'bg-rose-500/20 text-rose-100 ring-1 ring-inset ring-rose-400/40',
        compactTag: '♥ Hẹn hò',
      };
    case 'rumored_dating':
      return {
        status,
        shortLabel: 'Tin đồn / Lộ hint',
        fullLabel: 'Tin đồn hẹn hò / lộ hint',
        badgeClass:
          'bg-amber-500/20 text-amber-100 ring-1 ring-inset ring-amber-400/40',
        compactTag: 'Tin đồn',
      };
    case 'married_engaged':
      return {
        status,
        shortLabel: 'Kết hôn / Đính hôn',
        fullLabel: 'Đã kết hôn / Vợ chồng',
        badgeClass:
          'bg-emerald-500/20 text-emerald-100 ring-1 ring-inset ring-emerald-400/40',
        compactTag: 'Kết hôn',
      };
    default:
      return {
        status: 'single_private',
        shortLabel: 'Độc thân / Giữ kín',
        fullLabel: 'Độc thân / Giữ kín đời tư',
        badgeClass:
          'bg-slate-500/20 text-slate-200 ring-1 ring-inset ring-slate-400/35',
        compactTag: 'Độc thân',
      };
  }
}

interface SeedCelebrityRelationshipTemplate {
  artistName: string;
  artistHandle: string;
  artistRole: string;
  partnerName?: string;
  partnerRole?: string;
  status: ShowbizCelebrityRelationshipStatus;
  statusLabel: string;
  headline: string;
  detail: string;
  regions: Array<ShowbizRegionId | 'all'>;
}

const SEED_CELEBRITY_RELATIONSHIPS: SeedCelebrityRelationshipTemplate[] = [
  {
    artistName: 'Taylor Swift',
    artistHandle: '@taylorswift',
    artistRole: 'Siêu sao Pop toàn cầu',
    partnerName: 'Travis Kelce',
    partnerRole: 'Ngôi sao NFL',
    status: 'public_dating',
    statusLabel: 'Đang hẹn hò công khai',
    headline: 'Taylor Swift & Travis Kelce sánh đôi sau hậu trường đêm diễn',
    detail:
      'Cả hai tiếp tục xuất hiện công khai đầy tình cảm sau lịch trình dày đặc, được người hâm mộ và truyền thông quốc tế gọi là cặp đôi quyền lực bậc nhất showbiz.',
    regions: ['us_west_global', 'global_international', 'uk_europe', 'all'],
  },
  {
    artistName: 'Beyoncé',
    artistHandle: '@beyonce',
    artistRole: 'Biểu tượng Pop / R&B',
    partnerName: 'Jay-Z',
    partnerRole: 'Rapper & Tỷ phú âm nhạc',
    status: 'married_engaged',
    statusLabel: 'Đã kết hôn / Vợ chồng',
    headline: 'Vợ chồng Beyoncé & Jay-Z giữ vững đế chế hôn nhân bền chặt',
    detail:
      'Cặp vợ chồng quyền lực vừa cùng xuất hiện tại buổi tiệc riêng của giới sản xuất âm nhạc và dành lời ủng hộ cho các dự án album mới.',
    regions: ['us_west_global', 'global_international', 'uk_europe', 'all'],
  },
  {
    artistName: 'Justin Bieber',
    artistHandle: '@justinbieber',
    artistRole: 'Siêu sao Pop / R&B',
    partnerName: 'Hailey Bieber',
    partnerRole: 'Người mẫu & Doanh nhân Rhode',
    status: 'married_engaged',
    statusLabel: 'Đã kết hôn / Vợ chồng',
    headline: 'Justin & Hailey Bieber chia sẻ khoảnh khắc đời thường gia đình nhỏ',
    detail:
      'Bất chấp những đồn đoán từ paparazzi, vợ chồng nhà Bieber vẫn thường xuyên đi ăn tối riêng tư tại Los Angeles và đăng ảnh kỷ niệm hạnh phúc.',
    regions: ['us_west_global', 'global_international', 'all'],
  },
  {
    artistName: 'Rihanna',
    artistHandle: '@badgalriri',
    artistRole: 'Ca sĩ & Biểu tượng thời trang',
    partnerName: 'A$AP Rocky',
    partnerRole: 'Rapper & Biểu tượng Streetwear',
    status: 'public_dating',
    statusLabel: 'Đang hẹn hò công khai · Gia đình nhỏ',
    headline: 'Rihanna & A$AP Rocky gây sốt thảm đỏ với gu thời trang đôi',
    detail:
      'Cặp đôi tiếp tục chứng minh độ ăn ý cả trong đời sống gia đình lẫn các chiến dịch thời trang cao cấp tại Paris và New York.',
    regions: ['us_west_global', 'global_international', 'uk_europe', 'all'],
  },
  {
    artistName: 'Zendaya',
    artistHandle: '@zendaya',
    artistRole: 'Diễn viên & Biểu tượng thời trang',
    partnerName: 'Tom Holland',
    partnerRole: 'Diễn viên Hollywood',
    status: 'married_engaged',
    statusLabel: 'Đã đính hôn / Công khai gắn bó',
    headline: 'Zendaya & Tom Holland được khen hết lời vì cách yêu kín đáo mà bền vững',
    detail:
      'Dù hạn chế chia sẻ đời tư trên mạng xã hội, cặp đôi vẫn luôn đồng hành ủng hộ nhau tại các buổi công chiếu phim và sự kiện lớn.',
    regions: ['us_west_global', 'uk_europe', 'global_international'],
  },
  {
    artistName: 'Sabrina Carpenter',
    artistHandle: '@sabrinacarpenter',
    artistRole: 'Ca sĩ Pop Top Billboard',
    partnerName: 'Một đạo diễn / diễn viên trẻ Hollywood',
    status: 'rumored_dating',
    statusLabel: 'Tin đồn hẹn hò / Lộ hint',
    headline: 'Netizen soi hàng loạt hint Sabrina Carpenter đi ăn tối muộn tại Tây Hollywood',
    detail:
      'Ống kính paparazzi bắt gặp hai nhân vật rời cùng một nhà hàng cách nhau 10 phút; phía đại diện chưa lên tiếng xác nhận khiến cộng đồng MXH bàn tán sôi nổi.',
    regions: ['us_west_global', 'global_international', 'uk_europe'],
  },
  {
    artistName: 'The Weeknd',
    artistHandle: '@theweeknd',
    artistRole: 'Siêu sao R&B / Pop',
    status: 'single_private',
    statusLabel: 'Độc thân / Giữ kín đời tư',
    headline: 'The Weeknd tập trung toàn lực cho dự án âm nhạc, giữ kín chuyện tình cảm',
    detail:
      'Nam ca sĩ gần như không xuất hiện tin đồn hẹn hò mới trong thời gian qua, dồn lịch trình cho phòng thu và chuỗi sân khấu lớn.',
    regions: ['us_west_global', 'global_international', 'uk_europe'],
  },
  {
    artistName: 'IU',
    artistHandle: '@dlwlrma',
    artistRole: 'Nữ hoàng nhạc số K-Pop & Diễn viên',
    partnerName: 'Lee Jong-suk',
    partnerRole: 'Diễn viên hạng A Hàn Quốc',
    status: 'public_dating',
    statusLabel: 'Đang hẹn hò công khai',
    headline: 'IU & Lee Jong-suk vẫn âm thầm ủng hộ lịch trình concert và phim ảnh của nhau',
    detail:
      'Cặp đôi nổi tiếng xứ Hàn giữ phong cách yêu tinh tế, ít phô trương nhưng luôn nhận được lời chúc phúc nồng nhiệt từ người hâm mộ.',
    regions: ['kpop_korea', 'global_international', 'all'],
  },
  {
    artistName: 'Taeyang',
    artistHandle: '@__youngbae__',
    artistRole: 'Nghệ sĩ K-Pop / Vocalist huyền thoại',
    partnerName: 'Min Hyo-rin',
    partnerRole: 'Diễn viên Hàn Quốc',
    status: 'married_engaged',
    statusLabel: 'Đã kết hôn / Vợ chồng',
    headline: 'Vợ chồng Taeyang & Min Hyo-rin được nhắc tên là hình mẫu hôn nhân K-Pop',
    detail:
      'Nam ca sĩ thường xuyên nhắc đến vợ và gia đình với sự trân trọng trong các buổi phỏng vấn âm nhạc gần đây.',
    regions: ['kpop_korea', 'global_international'],
  },
  {
    artistName: 'Jennie',
    artistHandle: '@jennierubyjane',
    artistRole: 'Nghệ sĩ Solo & Biểu tượng thời trang',
    partnerName: 'Một nghệ sĩ / nhà sản xuất quốc tế',
    status: 'rumored_dating',
    statusLabel: 'Tin đồn hẹn hò / Giữ kín đời tư',
    headline: 'MXH K-Pop rộ suy đoán sau loạt ảnh check-in trùng địa điểm tại Seoul & Paris',
    detail:
      'Cộng đồng mạng soi ra phụ kiện tương đồng và góc chụp giống nhau; phía công ty giữ nguyên lập trường tôn trọng đời sống riêng tư của nghệ sĩ.',
    regions: ['kpop_korea', 'global_international', 'us_west_global', 'all'],
  },
  {
    artistName: 'G-Dragon',
    artistHandle: '@xxxibgdrgn',
    artistRole: 'Biểu tượng K-Pop & Thời trang',
    status: 'rumored_dating',
    statusLabel: 'Tin đồn / Bắt gặp cùng hội bạn VIP',
    headline: 'G-Dragon gây chú ý khi xuất hiện tại tiệc kín nghệ thuật cùng gương mặt lạ',
    detail:
      'Chỉ một khoảnh khắc mờ hậu trường cũng đủ khiến từ khóa đời tư của nam nghệ sĩ leo thẳng top tìm kiếm Hàn Quốc trong vài giờ.',
    regions: ['kpop_korea', 'global_international'],
  },
  {
    artistName: 'Karina',
    artistHandle: '@katarinabluu',
    artistRole: 'Idol Gen 4 hàng đầu',
    status: 'single_private',
    statusLabel: 'Độc thân / Tập trung sự nghiệp',
    headline: 'Karina kín lịch comeback & quảng cáo, khẳng định ưu tiên âm nhạc',
    detail:
      'Nữ idol nhận được nhiều thiện cảm nhờ thái độ làm việc chuyên nghiệp và giữ khoảng cách an toàn trước mọi tin đồn bên lề.',
    regions: ['kpop_korea'],
  },
  {
    artistName: 'Đông Nhi',
    artistHandle: '@dongnhi',
    artistRole: 'Ca sĩ V-Pop hạng A',
    partnerName: 'Ông Cao Thắng',
    partnerRole: 'Nhà sản xuất & Doanh nhân giải trí',
    status: 'married_engaged',
    statusLabel: 'Đã kết hôn / Vợ chồng',
    headline: 'Gia đình Đông Nhi & Ông Cao Thắng tiếp tục gây bão tương tác trên MXH',
    detail:
      'Cặp vợ chồng lâu năm của V-biz vừa chia sẻ bộ ảnh đời thường ấm áp bên cạnh lịch trình điều hành công ty giải trí.',
    regions: ['vpop_vietnam'],
  },
  {
    artistName: 'Sơn Tùng M-TP',
    artistHandle: '@sontungmtp',
    artistRole: 'Siêu sao V-Pop',
    status: 'rumored_dating',
    statusLabel: 'Tin đồn / Giữ kín đời tư',
    headline: 'Netizen V-biz tiếp tục bàn tán về loạt hint đời tư kín tiếng của Sơn Tùng M-TP',
    detail:
      'Như thường lệ, nam ca sĩ chọn im lặng tuyệt đối trước các suy đoán trên mạng và chỉ đăng ảnh phòng thu úp mở sản phẩm mới.',
    regions: ['vpop_vietnam'],
  },
  {
    artistName: 'HIEUTHUHAI',
    artistHandle: '@hieuthuhai',
    artistRole: 'Rapper & Nghệ sĩ giải trí Top V-Pop',
    partnerName: 'Bạn gái tin đồn ngoài ngành',
    status: 'rumored_dating',
    statusLabel: 'Tin đồn hẹn hò / Lộ hint',
    headline: 'Fan soi chi tiết check-in trùng khớp của HIEUTHUHAI trong kỳ nghỉ ngắn ngày',
    detail:
      'Dù giữ kín chuyện tình cảm để tránh ồn ào, các góc ảnh trùng thời điểm vẫn khiến cộng đồng fan bàn luận rôm rả dưới phần bình luận.',
    regions: ['vpop_vietnam'],
  },
  {
    artistName: 'tlinh',
    artistHandle: '@lf.tlinh',
    artistRole: 'Nghệ sĩ R&B / Hip-Hop V-Pop',
    status: 'single_private',
    statusLabel: 'Độc thân / Tập trung âm nhạc',
    headline: 'tlinh tập trung sản xuất nhạc và diễn festival, giữ kín chuyện cá nhân',
    detail:
      'Nữ nghệ sĩ ghi điểm khi dồn năng lượng vào sân khấu live và các bản thu mới thay vì vướng vào ồn ào đời tư.',
    regions: ['vpop_vietnam'],
  },
  {
    artistName: 'Kenshi Yonezu',
    artistHandle: '@hachi_08',
    artistRole: 'Nhạc sĩ & Ca sĩ hàng đầu Nhật Bản',
    status: 'single_private',
    statusLabel: 'Độc thân / Giữ kín đời tư',
    headline: 'Kenshi Yonezu gần như nói không với scandal, tập trung sáng tác',
    detail:
      'Truyền thông Nhật Bản đánh giá nam nghệ sĩ là một trong những gương mặt kín tiếng nhất J-Pop về đời sống cá nhân.',
    regions: ['jpop_japan'],
  },
  {
    artistName: 'Gen Hoshino',
    artistHandle: '@iamgenhoshino',
    artistRole: 'Ca sĩ & Diễn viên J-Pop',
    partnerName: 'Yui Aragaki',
    partnerRole: 'Diễn viên hạng A Nhật Bản',
    status: 'married_engaged',
    statusLabel: 'Đã kết hôn / Vợ chồng',
    headline: 'Vợ chồng Gen Hoshino & Yui Aragaki dập tan tin đồn thất thiệt bằng sự gắn bó',
    detail:
      'Cặp đôi quốc dân của làng giải trí Nhật Bản tiếp tục nhận được sự yêu mến lớn sau những chia sẻ ấm áp trên radio.',
    regions: ['jpop_japan'],
  },
];

function makeRelationshipGossipKey(
  artistName: string,
  status: ShowbizCelebrityRelationshipStatus,
  storyDayKey: string,
): string {
  return `${normalizeMatchKey(artistName)}::${status}::${storyDayKey || 'day0'}`;
}

function createCelebrityGossipPostForRecord(
  state: ArkState,
  record: ShowbizCelebrityRelationshipRecord,
  clockStamp: ReturnType<typeof getStoryClockStamp>,
): ShowbizPhonePost {
  const now = Date.now();
  const region = resolveShowbizRegion(state, state.showbizPhone);
  const regionMeta = getShowbizRegionMeta(region);
  const outletName =
    region === 'kpop_korea'
      ? 'Dispatch K-Buzz'
      : region === 'vpop_vietnam'
        ? 'V-Biz Radar 24h'
        : region === 'jpop_japan'
          ? 'Tokyo Showbiz Weekly'
          : regionMeta.mediaOutlets[0] || 'Pop Crave Insider';
  const outletHandle = `@${normalizeMatchKey(outletName).replace(/\s+/g, '') || 'showbizradar'}`;
  const meta = getCelebrityRelationshipStatusMeta(record.status);
  const partnerLine = record.partnerName
    ? ` cùng ${record.partnerName}${record.partnerRole ? ` (${record.partnerRole})` : ''}`
    : '';
  const dateTag = clockStamp?.dateLabel ? `[${clockStamp.dateLabel}] ` : '';

  const content = `${dateTag}[${meta.fullLabel.toUpperCase()}] ${record.headline}\n\n${record.detail}${partnerLine ? `\nNhân vật được nhắc tên: ${record.artistName}${partnerLine}.` : ''}`;

  const commentTemplates: Array<{
    name: string;
    handle: string;
    badge: string;
    group: ShowbizPhoneComment['authorGroup'];
    text: string;
  }> =
    record.status === 'married_engaged'
      ? [
          {
            name: 'Linh Chi',
            handle: '@linhchi_music',
            badge: 'Fan lâu năm',
            group: 'fan',
            text: `Nhìn ${record.artistName}${record.partnerName ? ` và ${record.partnerName}` : ''} bền chặt vậy mà ngưỡng mộ thật sự, đúng chuẩn cặp đôi đẹp nhất giới giải trí!`,
          },
          {
            name: 'Minh Khôi',
            handle: '@khoi_charts',
            badge: 'Qua đường',
            group: 'netizen',
            text: 'Ít ồn ào mà vẫn giữ được phong độ âm nhạc lẫn gia đình, hiếm có ai làm được như vậy.',
          },
          {
            name: 'PopTea Daily',
            handle: '@popteadaily',
            badge: 'Tin Showbiz',
            group: 'netizen',
            text: `Bài đăng vừa lên chưa đầy 30 phút đã leo top bàn luận rồi, độ phủ của ${record.artistName} vẫn quá khủng.`,
          },
        ]
      : record.status === 'public_dating'
        ? [
            {
              name: 'Hana Kim',
              handle: '@hanakim_stan',
              badge: 'Fan cứng',
              group: 'fan',
              text: `Công khai yêu đương đàng hoàng thế này nhìn dễ thương quá trời, chúc ${record.artistName}${record.partnerName ? ` & ${record.partnerName}` : ''} luôn hạnh phúc!`,
            },
            {
              name: 'Jayden Brooks',
              handle: '@jayden_b',
              badge: 'Netizen',
              group: 'netizen',
              text: 'Hai người đứng cạnh nhau visual với khí chất hợp nhau thật, đi sự kiện nào cũng chiếm trọn spotlight.',
            },
            {
              name: 'ScepticEye',
              handle: '@scepticeye99',
              badge: 'Cà khịa',
              group: 'netizen',
              text: 'Cứ mỗi lần chuẩn bị ra dự án mới là báo chí lại réo tên cặp này liên tục, PR khéo thật.',
            },
          ]
        : record.status === 'rumored_dating'
          ? [
              {
                name: 'Thám tử MXH',
                handle: '@soihint_247',
                badge: 'Soi hint',
                group: 'netizen',
                text: `Mấy tấm ảnh check-in trùng góc chụp lẫn khung giờ kia thì khó mà trùng hợp ngẫu nhiên được lắm nha!`,
              },
              {
                name: 'Mina Park',
                handle: '@minapark_vibe',
                badge: 'Fan bảo vệ',
                group: 'fan',
                text: `Chưa có xác nhận chính thức từ phía ${record.artistName} đâu mọi người ơi, đừng suy diễn quá đà kẻo ảnh hưởng nghệ sĩ.`,
              },
              {
                name: 'Alex Turner Fan',
                handle: '@indie_radar',
                badge: 'Qua đường',
                group: 'netizen',
                text: 'Công ty im lặng kiểu "không xác nhận đời tư nghệ sĩ" thường là 80% có gì đó thật rồi đó haha.',
              },
            ]
          : [
              {
                name: 'Bảo Ngọc',
                handle: '@baongoc_playlist',
                badge: 'Fan âm nhạc',
                group: 'fan',
                text: `${record.artistName} cứ giữ kín đời tư rồi thả nhạc chất lượng đều đều thế này là fan yên tâm nhất!`,
              },
              {
                name: 'Kevin Tran',
                handle: '@kevintran_biz',
                badge: 'Khán giả',
                group: 'netizen',
                text: 'Tập trung sự nghiệp ở giai đoạn đỉnh cao là lựa chọn khôn ngoan, tránh thị phi không đáng có.',
              },
            ];

  const comments: ShowbizPhoneComment[] = commentTemplates.map((ct, idx) => ({
    id: `sb_celeb_cm_${now}_${idx}`,
    authorId: `celeb_cm_${idx}`,
    authorName: ct.name,
    authorHandle: ct.handle,
    authorGroup: ct.group,
    authorBadge: ct.badge,
    likes: Math.max(12, 180 - idx * 45 + (now % 37)),
    text: ct.text,
    createdAt: now - (commentTemplates.length - idx) * 60_000,
    ...(clockStamp
      ? {
          storyClockMinutes: clockStamp.clockMinutes,
          storyDateLabel: clockStamp.dateLabel,
          storyDayKey: clockStamp.dayKey,
        }
      : {}),
  }));

  const artistTag = record.artistName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .slice(0, 20);

  return {
    id: `sb_celeb_rel_${now}_${Math.random().toString(36).slice(2, 6)}`,
    authorId: `gossip_${normalizeMatchKey(outletName) || 'radar'}`,
    authorName: outletName,
    authorHandle: outletHandle,
    authorRole: 'Bản tin Đời tư & Showbiz',
    authorType: record.status === 'rumored_dating' ? 'gossip' : 'media',
    verified: true,
    content,
    hashtags: [
      artistTag || 'Showbiz',
      record.status === 'married_engaged'
        ? 'ShowbizCouple'
        : record.status === 'public_dating'
          ? 'DatingNews'
          : record.status === 'rumored_dating'
            ? 'RumorRadar'
            : 'DoiTuSao',
      'ShowbizRadar',
    ],
    likes: record.status === 'rumored_dating' ? 4_820 : 3_150,
    shares: record.status === 'rumored_dating' ? 910 : 540,
    comments,
    createdAt: now,
    ...(clockStamp
      ? {
          storyClockMinutes: clockStamp.clockMinutes,
          storyDateLabel: clockStamp.dateLabel,
          storyDayKey: clockStamp.dayKey,
        }
      : {}),
  };
}

/**
 * Quét cốt truyện gần nhất để phát hiện diễn biến hẹn hò / tin đồn / kết hôn của nghệ sĩ bên ngoài
 * (tuyệt đối không gán bừa cho MC).
 */
function detectStoryCelebrityRelationshipUpdates(
  state: ArkState,
  phone: ShowbizPhoneState,
  clockStamp: ReturnType<typeof getStoryClockStamp>,
): ShowbizCelebrityRelationshipRecord[] {
  const turns = (state.turns || []).slice(-6);
  if (turns.length === 0) return [];

  const recentText = turns
    .map((t) => `${t.user || ''}\n${t.assistant || ''}`)
    .join('\n');
  if (
    !/(hẹn hò|yêu nhau|công khai tình cảm|tin đồn tình ái|lộ hint|bắt gặp đi ăn|kết hôn|đính hôn|vợ chồng|chia tay|độc thân)/i.test(
      recentText,
    )
  ) {
    return [];
  }

  const mc = getShowbizMcProfile(state);
  const mcKeySet = new Set(
    [mc.name, mc.realName, state.player?.name]
      .filter(Boolean)
      .map((s) => normalizeMatchKey(s)),
  );

  const candidates = new Map<string, { name: string; handle?: string; role?: string }>();
  for (const c of phone.contacts || []) {
    const k = normalizeMatchKey(c.name);
    if (k && !mcKeySet.has(k)) {
      candidates.set(k, { name: c.name, handle: c.handle, role: c.role });
    }
  }
  for (const entry of (phone.economy?.billboard || []).slice(0, 20)) {
    const primary = entry.artist.split(/\s*(?:&|feat\.?|ft\.?|x|,)\s*/i)[0]?.trim();
    const k = normalizeMatchKey(primary);
    if (primary && k && !mcKeySet.has(k) && !candidates.has(k)) {
      candidates.set(k, { name: primary, role: 'Nghệ sĩ Top Billboard' });
    }
  }

  const found: ShowbizCelebrityRelationshipRecord[] = [];
  const now = Date.now();
  const dayKey = clockStamp?.dayKey || 'day0';

  for (const [, cand] of candidates) {
    const escaped = cand.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const sentenceRe = new RegExp(`[^.\\n!?]*${escaped}[^.\\n!?]*`, 'gi');
    const matches = recentText.match(sentenceRe);
    if (!matches || matches.length === 0) continue;
    const hitSentence = matches.find((s) =>
      /(hẹn hò|yêu nhau|công khai|tin đồn|lộ hint|bắt gặp|kết hôn|đính hôn|vợ chồng|chia tay|độc thân)/i.test(
        s,
      ),
    );
    if (!hitSentence) continue;

    let status: ShowbizCelebrityRelationshipStatus = 'rumored_dating';
    let statusLabel = 'Tin đồn hẹn hò / lộ hint';
    if (/(kết hôn|đính hôn|vợ chồng|đám cưới)/i.test(hitSentence)) {
      status = 'married_engaged';
      statusLabel = /(đính hôn)/i.test(hitSentence)
        ? 'Đã đính hôn'
        : 'Đã kết hôn / Vợ chồng';
    } else if (/(chia tay|độc thân|giữ kín)/i.test(hitSentence)) {
      status = 'single_private';
      statusLabel = /(chia tay)/i.test(hitSentence)
        ? 'Vừa xác nhận chia tay'
        : 'Độc thân / Giữ kín đời tư';
    } else if (/(công khai|xác nhận hẹn hò|chính thức hẹn hò)/i.test(hitSentence)) {
      status = 'public_dating';
      statusLabel = 'Đang hẹn hò công khai';
    }

    const cleanSnippet = hitSentence.replace(/\s+/g, ' ').trim().slice(0, 180);
    found.push({
      id: `celeb_story_${normalizeMatchKey(cand.name)}_${dayKey}`,
      artistName: cand.name,
      ...(cand.handle ? { artistHandle: cand.handle } : {}),
      artistRole: cand.role || 'Nghệ sĩ trong cốt truyện',
      status,
      statusLabel,
      headline: `${cand.name}: ${statusLabel} (cập nhật từ mạch truyện)`,
      detail: cleanSnippet,
      sourceOrigin: 'story',
      storyDayKey: dayKey,
      storyDateLabel: clockStamp?.dateLabel,
      storyClockMinutes: clockStamp?.clockMinutes,
      updatedAt: now,
      isBreakingToday: true,
    });
    if (found.length >= 3) break;
  }

  return found;
}

/**
 * Đồng bộ & cập nhật bảng tình trạng đời tư (hẹn hò, tin đồn, kết hôn, độc thân)
 * của dàn nghệ sĩ top / người nổi tiếng trên MXH theo đúng mốc in-game time.
 * Đảm bảo KHÔNG lặp tin cũ như mới xảy ra khi đã sang ngày mới.
 */
export function syncCelebrityRelationshipsWithWorld(
  state: ArkState,
  phone: ShowbizPhoneState,
  options?: {
    forceNewUpdate?: boolean;
    publishGossipPost?: boolean;
  },
): {
  nextPhone: ShowbizPhoneState;
  addedOrUpdatedCount: number;
  publishedPost?: ShowbizPhonePost;
  summary: string;
} {
  const now = Date.now();
  const region = resolveShowbizRegion(state, phone);
  const clockStamp = getStoryClockStamp(state.memory?.storyClock);
  const currentDayKey = clockStamp?.dayKey || 'day_init';
  const prevDayKey = phone.lastCelebrityRelationshipDayKey || '';
  const dayChanged = Boolean(prevDayKey && prevDayKey !== currentDayKey);

  const mc = getShowbizMcProfile(state);
  const mcKeySet = new Set(
    [mc.name, mc.realName, state.player?.name]
      .filter(Boolean)
      .map((s) => normalizeMatchKey(s)),
  );

  // 1. Demote older records so past days' news are NEVER marked as breaking today
  const existingMap = new Map<string, ShowbizCelebrityRelationshipRecord>();
  for (const rec of phone.celebrityRelationships || []) {
    const key = normalizeMatchKey(rec.artistName);
    if (!key || mcKeySet.has(key)) continue;
    existingMap.set(key, {
      ...rec,
      isBreakingToday: rec.storyDayKey === currentDayKey,
    });
  }

  const seenSet = new Set<string>(phone.seenCelebrityGossipKeys || []);
  let addedOrUpdatedCount = 0;
  let featuredForPost: ShowbizCelebrityRelationshipRecord | null = null;

  // 2. Story-driven celebrity relationship updates take highest priority
  const storyUpdates = detectStoryCelebrityRelationshipUpdates(
    state,
    phone,
    clockStamp,
  );
  for (const su of storyUpdates) {
    const key = normalizeMatchKey(su.artistName);
    const gossipKey = makeRelationshipGossipKey(
      su.artistName,
      su.status,
      currentDayKey,
    );
    const prev = existingMap.get(key);
    if (
      !prev ||
      prev.status !== su.status ||
      prev.detail !== su.detail ||
      !seenSet.has(gossipKey)
    ) {
      existingMap.set(key, su);
      seenSet.add(gossipKey);
      addedOrUpdatedCount += 1;
      if (!featuredForPost) featuredForPost = su;
    }
  }

  // 3. Seed realistic regional + global top celebrities on initial setup
  if (existingMap.size < 6) {
    const prioritized = [
      ...SEED_CELEBRITY_RELATIONSHIPS.filter((s) => s.regions.includes(region)),
      ...SEED_CELEBRITY_RELATIONSHIPS.filter(
        (s) => !s.regions.includes(region) && s.regions.includes('all'),
      ),
    ];
    for (const tpl of prioritized) {
      if (existingMap.size >= 10) break;
      const key = normalizeMatchKey(tpl.artistName);
      if (!key || mcKeySet.has(key) || existingMap.has(key)) continue;
      const rec: ShowbizCelebrityRelationshipRecord = {
        id: `celeb_seed_${key}`,
        artistName: tpl.artistName,
        artistHandle: tpl.artistHandle,
        artistRole: tpl.artistRole,
        ...(tpl.partnerName ? { partnerName: tpl.partnerName } : {}),
        ...(tpl.partnerRole ? { partnerRole: tpl.partnerRole } : {}),
        status: tpl.status,
        statusLabel: tpl.statusLabel,
        headline: tpl.headline,
        detail: tpl.detail,
        sourceOrigin: 'showbiz_roster',
        storyDayKey: currentDayKey,
        storyDateLabel: clockStamp?.dateLabel,
        storyClockMinutes: clockStamp?.clockMinutes,
        updatedAt: now,
        isBreakingToday: false,
      };
      existingMap.set(key, rec);
      seenSet.add(makeRelationshipGossipKey(rec.artistName, rec.status, currentDayKey));
      addedOrUpdatedCount += 1;
    }
  }

  // 4. Fresh evolution when in-game day advances OR user clicks "Cập nhật tin đời tư"
  if (dayChanged || options?.forceNewUpdate) {
    // Collect top chart artists not yet given a breaking update today
    const chartPool: Array<{ name: string; rank: number; track: string }> = [];
    for (const e of (phone.economy?.billboard || []).slice(0, 25)) {
      const primary = e.artist.split(/\s*(?:&|feat\.?|ft\.?|x|,)\s*/i)[0]?.trim();
      if (!primary || mcKeySet.has(normalizeMatchKey(primary))) continue;
      if (!chartPool.some((c) => normalizeMatchKey(c.name) === normalizeMatchKey(primary))) {
        chartPool.push({ name: primary, rank: e.rank, track: e.title });
      }
    }

    // Try evolving an existing rumored couple OR picking a fresh unseen chart artist
    const existingList = Array.from(existingMap.values());
    let evolved: ShowbizCelebrityRelationshipRecord | null = null;

    // A. Evolve an older rumor into fresh twist (only if not already updated today)
    const oldRumor = existingList.find(
      (r) =>
        r.status === 'rumored_dating' &&
        r.storyDayKey !== currentDayKey &&
        !seenSet.has(
          makeRelationshipGossipKey(r.artistName, 'public_dating', currentDayKey),
        ),
    );
    if (oldRumor && (options?.forceNewUpdate || dayChanged)) {
      const confirms = (now + existingList.length) % 2 === 0;
      const nextStatus: ShowbizCelebrityRelationshipStatus = confirms
        ? 'public_dating'
        : 'single_private';
      evolved = {
        ...oldRumor,
        status: nextStatus,
        statusLabel: confirms
          ? 'Đang hẹn hò công khai'
          : 'Phủ nhận tin đồn / Độc thân',
        headline: confirms
          ? `${oldRumor.artistName} chính thức xác nhận mối quan hệ tình cảm sau chuỗi tin đồn`
          : `Phía ${oldRumor.artistName} lên tiếng phủ nhận tin đồn hẹn hò, khẳng định chỉ là đồng nghiệp`,
        detail: confirms
          ? `Sau nhiều ngày netizen soi hint, đại diện của ${oldRumor.artistName} xác nhận cả hai đang tìm hiểu nghiêm túc và mong khán giả ủng hộ.`
          : `Công ty quản lý của ${oldRumor.artistName} bác bỏ suy đoán trên MXH, cho biết lịch trình hiện tại hoàn toàn dành cho âm nhạc.`,
        storyDayKey: currentDayKey,
        storyDateLabel: clockStamp?.dateLabel,
        storyClockMinutes: clockStamp?.clockMinutes,
        updatedAt: now,
        isBreakingToday: true,
        linkedPostId: undefined,
      };
    }

    // B. Otherwise pick a fresh top-chart artist with an unseen gossip angle for today
    if (!evolved) {
      const freshChartArtist = chartPool.find((c) => {
        const key = normalizeMatchKey(c.name);
        const cur = existingMap.get(key);
        if (cur && cur.storyDayKey === currentDayKey && cur.isBreakingToday) {
          return false;
        }
        return !seenSet.has(
          makeRelationshipGossipKey(c.name, 'rumored_dating', currentDayKey),
        );
      });
      if (freshChartArtist) {
        const key = normalizeMatchKey(freshChartArtist.name);
        const existingCur = existingMap.get(key);
        const statuses: Array<{
          status: ShowbizCelebrityRelationshipStatus;
          label: string;
          headline: string;
          detail: string;
          partner?: string;
        }> = [
          {
            status: 'rumored_dating',
            label: 'Tin đồn hẹn hò / Bắt gặp cùng nhau',
            headline: `${freshChartArtist.name} (Top #${freshChartArtist.rank} BXH) bị bắt gặp đi ăn tối riêng sau tiệc âm nhạc`,
            detail: `Giữa lúc ca khúc "${freshChartArtist.track}" đang phủ sóng BXH, hình ảnh ${freshChartArtist.name} rời tiệc cùng một nhân vật bí ẩn lập tức lọt top tìm kiếm MXH.`,
            partner: 'Nhân vật bí ẩn trong giới giải trí',
          },
          {
            status: 'public_dating',
            label: 'Đang hẹn hò công khai',
            headline: `${freshChartArtist.name} công khai ảnh sánh đôi đầy ngọt ngào giữa lịch trình tour`,
            detail: `Fan quốc tế bày tỏ sự thích thú khi chủ nhân bản hit "${freshChartArtist.track}" thoải mái chia sẻ khoảnh khắc hạnh phúc bên nửa kia.`,
            partner: existingCur?.partnerName || 'Nửa kia cùng ngành nghệ thuật',
          },
          {
            status: 'single_private',
            label: 'Độc thân / Giữ kín đời tư',
            headline: `${freshChartArtist.name} khẳng định đang độc thân, dồn sức cho kỷ nguyên âm nhạc mới`,
            detail: `Trong cuộc phỏng vấn mới nhất sau thành tích của "${freshChartArtist.track}", ${freshChartArtist.name} cười nói hiện chỉ muốn "hẹn hò với phòng thu".`,
          },
        ];
        const picked =
          statuses[(now + freshChartArtist.rank) % statuses.length];
        evolved = {
          id: existingCur?.id || `celeb_chart_${key}`,
          artistName: freshChartArtist.name,
          artistHandle:
            existingCur?.artistHandle ||
            `@${key.replace(/\s+/g, '') || 'artist'}`,
          artistRole:
            existingCur?.artistRole || `Nghệ sĩ Top #${freshChartArtist.rank} BXH`,
          ...(picked.partner ? { partnerName: picked.partner } : {}),
          status: picked.status,
          statusLabel: picked.label,
          headline: picked.headline,
          detail: picked.detail,
          sourceOrigin: 'chart_ecosystem',
          storyDayKey: currentDayKey,
          storyDateLabel: clockStamp?.dateLabel,
          storyClockMinutes: clockStamp?.clockMinutes,
          updatedAt: now,
          isBreakingToday: true,
        };
      }
    }

    if (evolved) {
      const k = normalizeMatchKey(evolved.artistName);
      existingMap.set(k, evolved);
      seenSet.add(
        makeRelationshipGossipKey(evolved.artistName, evolved.status, currentDayKey),
      );
      addedOrUpdatedCount += 1;
      if (!featuredForPost) featuredForPost = evolved;
    }
  }

  // Sort: breaking today first, then story-origin, then newest updatedAt
  const sortedRecords = Array.from(existingMap.values())
    .sort((a, b) => {
      const breakDiff = (b.isBreakingToday ? 1 : 0) - (a.isBreakingToday ? 1 : 0);
      if (breakDiff !== 0) return breakDiff;
      const originDiff =
        (b.sourceOrigin === 'story' ? 1 : 0) - (a.sourceOrigin === 'story' ? 1 : 0);
      if (originDiff !== 0) return originDiff;
      return b.updatedAt - a.updatedAt;
    })
    .slice(0, 32);

  let publishedPost: ShowbizPhonePost | undefined;
  let nextPosts = phone.posts || [];
  let nextEvents = phone.recentPhoneToStoryEvents || [];

  const shouldPublish =
    Boolean(options?.publishGossipPost) &&
    Boolean(featuredForPost) &&
    !featuredForPost?.linkedPostId;

  if (shouldPublish && featuredForPost) {
    publishedPost = createCelebrityGossipPostForRecord(
      state,
      featuredForPost,
      clockStamp,
    );
    featuredForPost.linkedPostId = publishedPost.id;
    nextPosts = [publishedPost, ...nextPosts].slice(0, 90);
    const ev: ShowbizPhoneToStoryEvent = {
      id: `p2s_celeb_${now}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'social',
      summary: `MXH bàn tán tin đời tư sao: ${featuredForPost.artistName} (${featuredForPost.statusLabel}) — ${featuredForPost.headline}`,
      ...(clockStamp
        ? {
            storyDateLabel: clockStamp.dateLabel,
            storyClockMinutes: clockStamp.clockMinutes,
          }
        : {}),
      createdAt: now,
    };
    nextEvents = [ev, ...nextEvents].slice(0, 18);
  }

  const nextPhone: ShowbizPhoneState = {
    ...phone,
    posts: nextPosts,
    celebrityRelationships: sortedRecords,
    lastCelebrityRelationshipDayKey: currentDayKey,
    seenCelebrityGossipKeys: Array.from(seenSet).slice(-60),
    recentPhoneToStoryEvents: nextEvents,
    stateRevision: (phone.stateRevision || 0) + 1,
  };

  const summary = featuredForPost
    ? `Cập nhật đời tư sao (${clockStamp?.dateLabel || 'hôm nay'}): ${featuredForPost.artistName} — ${featuredForPost.statusLabel}.`
    : `Đã đồng bộ ${sortedRecords.length} hồ sơ tình trạng hẹn hò & kết hôn của nghệ sĩ top theo mốc thời gian hiện tại.`;

  return {
    nextPhone,
    addedOrUpdatedCount,
    publishedPost,
    summary,
  };
}

export function publishCelebrityRelationshipPost(
  state: ArkState,
  phone: ShowbizPhoneState,
  recordId: string,
): {
  ok: true;
  nextPhone: ShowbizPhoneState;
  post: ShowbizPhonePost;
} | { ok: false; error: string } {
  const list = phone.celebrityRelationships || [];
  const target = list.find((r) => r.id === recordId);
  if (!target) {
    return { ok: false, error: 'Không tìm thấy hồ sơ nghệ sĩ để đăng bài.' };
  }
  const clockStamp = getStoryClockStamp(state.memory?.storyClock);
  const currentDayKey = clockStamp?.dayKey || 'day_init';
  if (target.linkedPostId && target.storyDayKey === currentDayKey) {
    const already = (phone.posts || []).find((p) => p.id === target.linkedPostId);
    if (already) {
      return {
        ok: false,
        error: `Tin về ${target.artistName} đã có trên bảng tin MXH trong ngày hôm nay rồi (tránh lặp tin cũ).`,
      };
    }
  }

  const post = createCelebrityGossipPostForRecord(state, target, clockStamp);
  const now = Date.now();
  const ev: ShowbizPhoneToStoryEvent = {
    id: `p2s_celeb_pub_${now}`,
    kind: 'social',
    summary: `Bản tin MXH vừa đăng về ${target.artistName} (${target.statusLabel}): ${target.headline}`,
    ...(clockStamp
      ? {
          storyDateLabel: clockStamp.dateLabel,
          storyClockMinutes: clockStamp.clockMinutes,
        }
      : {}),
    createdAt: now,
  };

  const nextPhone: ShowbizPhoneState = {
    ...phone,
    posts: [post, ...(phone.posts || [])].slice(0, 90),
    celebrityRelationships: list.map((r) =>
      r.id === recordId
        ? {
            ...r,
            linkedPostId: post.id,
            storyDayKey: currentDayKey,
            storyDateLabel: clockStamp?.dateLabel || r.storyDateLabel,
            isBreakingToday: true,
            updatedAt: now,
          }
        : r,
    ),
    recentPhoneToStoryEvents: [
      ev,
      ...(phone.recentPhoneToStoryEvents || []),
    ].slice(0, 18),
    stateRevision: (phone.stateRevision || 0) + 1,
  };

  return { ok: true, nextPhone, post };
}

export function findArtistRelationshipRecord(
  phone: ShowbizPhoneState | undefined,
  artistName: string,
): ShowbizCelebrityRelationshipRecord | undefined {
  const key = normalizeMatchKey(artistName);
  if (!key || !phone?.celebrityRelationships?.length) return undefined;
  return phone.celebrityRelationships.find((r) => {
    const rk = normalizeMatchKey(r.artistName);
    if (rk === key) return true;
    const primaryArtist = normalizeMatchKey(
      artistName.split(/\s*(?:&|feat\.?|ft\.?|x|,)\s*/i)[0],
    );
    return Boolean(primaryArtist && rk === primaryArtist);
  });
}

export function buildCelebrityRelationshipStoryPrompt(
  record: ShowbizCelebrityRelationshipRecord,
  mcName: string,
): string {
  const partnerPart = record.partnerName
    ? ` (đối phương: ${record.partnerName}${record.partnerRole ? ` — ${record.partnerRole}` : ''})`
    : '';
  const timePart = record.storyDateLabel ? ` · Mốc ${record.storyDateLabel}` : '';
  return `[Tin Đời tư Sao trên MXH Showbiz${timePart}]\n${mcName} lướt MXH thấy cộng đồng mạng đang bàn tán về ${record.artistName} — Trạng thái: ${record.statusLabel}${partnerPart}.\n- Tiêu đề: ${record.headline}\n- Diễn biến: ${record.detail}\nHãy đưa tin tức showbiz bên ngoài này vào câu chuyện một cách tự nhiên (cuộc trò chuyện lướt qua, không khí giới giải trí hoặc phản ứng phù hợp bối cảnh hiện tại).`;
}

