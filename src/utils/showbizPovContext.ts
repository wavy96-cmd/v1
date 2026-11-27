import type {
  ArkState,
  CompanionProfile,
  ShowbizMusicRelease,
  ShowbizPhoneContact,
  ShowbizPhoneState,
  ShowbizRegionId,
} from '../types/ark';
import { normalizeCharacterKey } from './characterUtils';
import { formatCompactCountDot } from './currencyFormat';
import {
  buildRegionYoutubeTop100Seeds,
  evaluateSubMilestoneStatus,
  getShowbizRegionMeta,
  isForeignCreatorForRegion,
  resolveActiveFourBarFocus,
  resolveShowbizRegion,
  sliceLyricsIntoFourBarBlocks,
} from './showbizRegionEngine';
import { getStoryBoundCompanionFromState } from './storage';

export interface ShowbizPovMainSwitchInput {
  isSwitched: boolean;
  activeMainName: string;
  formerMainNames: string[];
}

interface ResolvedPovTarget {
  key: string;
  name: string;
  handle?: string;
  role?: string;
  contact?: ShowbizPhoneContact;
  youtubeRank?: number | null;
  youtubeSubs?: number;
  spotifyRank?: number | null;
  followers?: number;
  sourcePriority: number;
  explicitlyMentionedInTurn: boolean;
  isSwitchedPovTarget: boolean;
}

const POV_SWITCH_CUE_RE =
  /(?:cắt\s*cảnh|chuyển\s*cảnh|chuyển\s*góc\s*nhìn|đổi\s*góc\s*nhìn|góc\s*nhìn\s*của|góc\s*nhìn\s*(?:phía|bên)|ở\s*phía\s*(?:bên)?|phía\s*bên|bên\s*phía|trong\s*lúc\s*đó|cùng\s*lúc\s*đó|đầu\s*dây\s*bên\s*kia|xem\s*phản\s*ứng\s*của|tại\s*(?:phòng\s*thu|nhà|hậu\s*trường|studio|biệt\s*thự|khách\s*sạn)\s*của|\bpov\b|scene\s*cut|cut\s*to|meanwhile|switch\s*(?:pov|to))/i;

const ANCIENT_WORLD_CUE_RE =
  /(?:tu\s*tiên|tiên\s*hiệp|huyền\s*huyễn|kiếm\s*hiệp|võ\s*lâm|giang\s*hồ|tông\s*môn|linh\s*khí|tu\s*luyện|cảnh\s*giới|trúc\s*cơ|kim\s*đan|nguyên\s*anh|hoàng\s*triều|cổ\s*đại|triều\s*đình)/i;

const MODERN_SHOWBIZ_CUE_RE =
  /(?:showbiz|idol|ca\s*sĩ|rapper|producer|nghệ\s*sĩ|streamer|youtuber|spotify|billboard|youtube|instagram|insta|album|single|mv\b|phòng\s*thu|studio|concert|tour|hollywood|los\s*angeles|bờ\s*tây|k-?pop|v-?pop|us-?uk|hiện\s*đại|đời\s*thường|truyền\s*thông|báo\s*chí|hãng\s*đĩa|label|tiktok|viral)/i;

function compactClip(text: string | undefined | null, maxChars: number): string {
  const clean = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(12, maxChars - 1)).trim()}…`;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function textMentionsNameOrHandle(
  haystackRaw: string,
  name: string,
  handle?: string,
): boolean {
  const hay = haystackRaw.toLowerCase();
  if (!hay) return false;
  const cleanHandle = String(handle || '')
    .trim()
    .toLowerCase();
  if (cleanHandle && cleanHandle.length >= 3) {
    const bare = cleanHandle.replace(/^@+/, '');
    if (hay.includes(`@${bare}`) || (bare.length >= 5 && hay.includes(bare))) {
      return true;
    }
  }
  const cleanName = String(name || '').trim();
  if (cleanName.length < 2) return false;
  const nameLower = cleanName.toLowerCase();
  if (nameLower.length >= 3 && hay.includes(nameLower)) {
    // Avoid matching very short 2-3 char substrings inside unrelated words
    if (nameLower.length <= 4) {
      const re = new RegExp(`(?:^|[^\\p{L}\\p{N}])${escapeRegExp(nameLower)}(?:$|[^\\p{L}\\p{N}])`, 'iu');
      return re.test(haystackRaw);
    }
    return true;
  }
  // Normalized accent-insensitive fallback for names >= 4 chars
  const normHay = normalizeCharacterKey(haystackRaw);
  const normName = normalizeCharacterKey(cleanName);
  if (normName.length >= 4 && normHay.includes(normName)) {
    return true;
  }
  return false;
}

function hasShowbizPhoneActivity(phone?: ShowbizPhoneState): boolean {
  if (!phone) return false;
  if ((phone.musicReleases || []).length > 0) return true;
  if ((phone.posts || []).length > 0) return true;
  if ((phone.newsArticles || []).length > 0) return true;
  if ((phone.trendingVideos || []).length > 0) return true;
  if ((phone.contacts || []).length > 0) return true;
  if (
    phone.dmThreads &&
    Object.values(phone.dmThreads).some((list) => Array.isArray(list) && list.length > 0)
  ) {
    return true;
  }
  if (
    (phone.groups || []).some((g) => Array.isArray(g.messages) && g.messages.length > 0)
  ) {
    return true;
  }
  return false;
}

function isShowbizPhoneRelevantForState(
  state: ArkState,
  activeComp: CompanionProfile | undefined,
): boolean {
  const phone = state.showbizPhone;
  const hasPhoneActivity = hasShowbizPhoneActivity(phone);
  const worldBlob = [
    state.world?.name,
    state.world?.genreLabel,
    state.world?.setting,
    state.player?.role,
    state.player?.description,
    activeComp?.name,
    activeComp?.worldSetting,
  ]
    .filter(Boolean)
    .join(' ');

  if (state.memory?.cultivation?.enabled && !hasPhoneActivity) {
    return false;
  }
  if (
    ANCIENT_WORLD_CUE_RE.test(worldBlob) &&
    !MODERN_SHOWBIZ_CUE_RE.test(worldBlob) &&
    !hasPhoneActivity
  ) {
    return false;
  }
  if (
    hasPhoneActivity ||
    Boolean(state.player?.region) ||
    Boolean(state.world?.region) ||
    Boolean(phone?.activeRegion) ||
    MODERN_SHOWBIZ_CUE_RE.test(worldBlob)
  ) {
    return true;
  }
  return false;
}

function resolveMainIdentityLightweight(
  state: ArkState,
  activeComp: CompanionProfile | undefined,
  phone: ShowbizPhoneState,
): {
  realName: string;
  displayName: string;
  handle: string;
  keySet: Set<string>;
} {
  const realName = (
    state.player?.name ||
    activeComp?.mc?.name ||
    'Nhân vật chính'
  ).trim();
  const displayName = (phone.customDisplayName || realName).trim();
  const handle = (
    phone.customHandle ||
    state.player?.handle ||
    `@${normalizeCharacterKey(displayName).replace(/\s+/g, '') || 'main'}`
  ).trim();
  const keySet = new Set<string>(
    [realName, displayName, handle.replace(/^@+/, '')]
      .map((s) => normalizeCharacterKey(s))
      .filter(Boolean),
  );
  return { realName, displayName, handle, keySet };
}

function formatFourBarSegmentsForPrompt(lyrics: string, maxBlocks = 4): string {
  const blocks = sliceLyricsIntoFourBarBlocks(lyrics || '');
  if (blocks.length === 0) return '';
  return blocks
    .slice(0, maxBlocks)
    .map((b, idx) => {
      const startBar = idx * 4 + 1;
      const endBar = startBar + Math.max(1, b.lines.length) - 1;
      const compactLines = b.lines.map((l) => compactClip(l, 72)).join(' / ');
      return `  • [4 bar #${idx + 1} · Bar ${startBar}-${endBar}]: "${compactLines}"`;
    })
    .join('\n');
}

function formatReleaseCompactLine(rel: ShowbizMusicRelease): string {
  const statsParts: string[] = [];
  if (rel.viewsCount > 0) {
    statsParts.push(`${formatCompactCountDot(rel.viewsCount)} view YT`);
  }
  if ((rel.spotifyStreams || 0) > 0) {
    statsParts.push(`${formatCompactCountDot(rel.spotifyStreams || 0)} stream Spotify`);
  }
  if (rel.billboardCurrentRank) {
    statsParts.push(`Billboard #${rel.billboardCurrentRank}`);
  }
  if (rel.audioQualityScore) {
    statsParts.push(`Âm thanh ${rel.audioQualityScore}/100`);
  }
  const epTracks = Array.isArray(rel.tracks) ? rel.tracks : [];
  const epTag = epTracks.length > 0 ? ` · EP ${epTracks.length} bài` : '';
  const epTrackPreview =
    epTracks.length > 0
      ? epTracks
          .slice(0, 6)
          .map((t) => {
            const trLine = (t.lyricBarFocusText || '')
              .split(/\r?\n/)
              .map((l) => l.trim())
              .find(Boolean);
            return `#${t.trackNumber} ${compactClip(t.title, 28)}${trLine ? ` ("${compactClip(trLine, 42)}")` : ''}`;
          })
          .join(', ')
      : '';

  const fourBarBreakdown = !epTrackPreview && rel.lyrics?.trim()
    ? formatFourBarSegmentsForPrompt(rel.lyrics, 4)
    : '';

  const focusRaw =
    rel.lyricBarFocusText?.trim() ||
    resolveActiveFourBarFocus(rel.lyrics || '', rel.lyricBarPresetId);
  const focusCompact = focusRaw
    ? compactClip(
        focusRaw
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 4)
          .join(' / '),
        150,
      )
    : '';
  const conceptCompact = compactClip(rel.description, 85);
  const distTag = rel.distributorName ? ` · ${rel.distributorName}` : '';
  const wavTag = rel.sourceWavFileName ? ` · file ${rel.sourceWavFileName}` : '';
  const baseLine = `- "${rel.title}" — ${rel.artistName} (${rel.genre}${epTag}${distTag}${wavTag}${statsParts.length ? ` · ${statsParts.join(', ')}` : ''})${conceptCompact ? ` | Concept: ${conceptCompact}` : ''}${epTrackPreview ? ` | Tracklist: ${epTrackPreview}` : ''}${!epTrackPreview && !fourBarBreakdown && focusCompact ? ` | 4-bar nổi bật: "${focusCompact}"` : ''}`;
  return fourBarBreakdown ? `${baseLine}\n${fourBarBreakdown}` : baseLine;
}

function collectMainNpcInteractionMemory(
  state: ArkState,
  phone: ShowbizPhoneState,
  target: ResolvedPovTarget,
  mc: { realName: string; displayName: string; keySet: Set<string> },
): string[] {
  const lines: string[] = [];
  const targetKey = target.key;
  const contact = target.contact;

  // 1. DM history (Showbiz Phone)
  if (contact && phone.dmThreads && Array.isArray(phone.dmThreads[contact.id])) {
    const msgs = phone.dmThreads[contact.id].filter((m) => !m.isSystemNotice);
    if (msgs.length > 0) {
      const lastMsg = msgs[msgs.length - 1];
      const isLastFromMc = Boolean(lastMsg.isMc || lastMsg.senderId === 'mc');
      const recent = msgs
        .slice(-3)
        .map((m) => {
          const fromMc = Boolean(m.isMc || m.senderId === 'mc');
          const who = fromMc ? mc.displayName : m.senderName || contact.name;
          const likeMark = m.liked ? ' [đã thả tim]' : '';
          return `${who}: "${compactClip(m.text, 80)}"${likeMark}`;
        })
        .join(' → ');
      const deliveryHint = lastMsg.deliveryNote
        ? ` (${compactClip(lastMsg.deliveryNote, 45)})`
        : '';
      const statusHint = isLastFromMc
        ? `Main là người nhắn sau cùng (NPC đã thấy/đang cân nhắc hồi âm hoặc bận lịch)${deliveryHint}`
        : `gần nhất ${contact.name} đã hồi âm${deliveryHint}`;
      lines.push(`  • DM (${msgs.length} tin · ${statusHint}): ${recent}`);
    }
  }

  // 2. Shared Group Chats
  const groupMentions: string[] = [];
  for (const grp of phone.groups || []) {
    const isMember =
      Boolean(contact && (grp.memberIds || []).includes(contact.id)) ||
      (grp.messages || []).some(
        (m) => normalizeCharacterKey(m.senderName) === targetKey,
      );
    if (!isMember) continue;
    const relevantMsgs = (grp.messages || [])
      .filter(
        (m) =>
          m.senderId === 'mc' ||
          normalizeCharacterKey(m.senderName) === targetKey ||
          (contact && m.senderId === contact.id),
      )
      .slice(-2);
    if (relevantMsgs.length > 0) {
      const snippet = relevantMsgs
        .map((m) => `${m.senderId === 'mc' ? mc.displayName : m.senderName}: "${compactClip(m.text, 70)}"`)
        .join(' | ');
      groupMentions.push(`Nhóm "${grp.name}": ${snippet}`);
    }
    if (groupMentions.length >= 2) break;
  }
  if (groupMentions.length > 0) {
    lines.push(`  • Chat nhóm chung: ${groupMentions.join(' ; ')}`);
  }

  // 3. Social Media Posts & Comments (Main <-> Target)
  const socialInteractions: string[] = [];
  for (const post of phone.posts || []) {
    const postAuthorKey = normalizeCharacterKey(post.authorName);
    const isTargetPost =
      postAuthorKey === targetKey ||
      Boolean(contact && post.authorId === contact.id);
    const isMcPost = Boolean(post.isMc || post.authorId === 'mc' || mc.keySet.has(postAuthorKey));

    if (isTargetPost) {
      const mcComments = (post.comments || []).filter(
        (cm) =>
          cm.isMc ||
          cm.authorId === 'mc' ||
          mc.keySet.has(normalizeCharacterKey(cm.authorName)),
      );
      if (mcComments.length > 0) {
        const lastCm = mcComments[mcComments.length - 1];
        socialInteractions.push(
          `Main từng bình luận dưới bài của ${target.name} ("${compactClip(post.content, 50)}"): "${compactClip(lastCm.text, 75)}"`,
        );
      } else if (post.likedByMc) {
        socialInteractions.push(
          `Main từng thả tim bài đăng của ${target.name} ("${compactClip(post.content, 55)}")`,
        );
      }
    } else if (isMcPost) {
      const targetComments = (post.comments || []).filter(
        (cm) =>
          normalizeCharacterKey(cm.authorName) === targetKey ||
          Boolean(contact && cm.authorId === contact.id),
      );
      if (targetComments.length > 0) {
        const lastCm = targetComments[targetComments.length - 1];
        socialInteractions.push(
          `${target.name} từng bình luận bài MXH của Main: "${compactClip(lastCm.text, 75)}"`,
        );
      }
    }
    if (socialInteractions.length >= 2) break;
  }
  if (socialInteractions.length > 0) {
    lines.push(`  • Tương tác MXH: ${socialInteractions.join(' ; ')}`);
  }

  // 4. Comments on Music Releases (Track / MV / Demo)
  const musicInteractions: string[] = [];
  for (const rel of phone.musicReleases || []) {
    const targetCm = (rel.comments || []).find(
      (cm) =>
        normalizeCharacterKey(cm.authorName) === targetKey ||
        Boolean(contact && cm.authorHandle && contact.handle && cm.authorHandle.toLowerCase() === contact.handle.toLowerCase()),
    );
    if (targetCm) {
      musicInteractions.push(
        `từng để lại bình luận ở bài "${rel.title}" của Main: "${compactClip(targetCm.text, 80)}"`,
      );
    }
    if (musicInteractions.length >= 2) break;
  }
  if (musicInteractions.length > 0) {
    lines.push(`  • Bình luận nhạc/video: ${musicInteractions.join(' ; ')}`);
  }

  // 5. Long-Term Memory entries mentioning this target
  const importanceWeight = (imp?: number | string): number => {
    if (typeof imp === 'number' && Number.isFinite(imp)) return imp;
    if (imp === 'critical') return 4;
    if (imp === 'high') return 3;
    if (imp === 'normal') return 2;
    return 1;
  };
  const memEntries = (state.memory?.entries || [])
    .filter((entry) => {
      if (!entry) return false;
      const inEntities = (entry.entities || []).some(
        (ent) => normalizeCharacterKey(ent) === targetKey,
      );
      if (inEntities) return true;
      return textMentionsNameOrHandle(
        `${entry.title || ''} ${entry.content || ''}`,
        target.name,
        target.handle,
      );
    })
    .sort(
      (a, b) =>
        (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) ||
        importanceWeight(b.importance) - importanceWeight(a.importance) ||
        (b.updatedAt || 0) - (a.updatedAt || 0),
    )
    .slice(0, 2);
  if (memEntries.length > 0) {
    const memStr = memEntries
      .map((e) => compactClip(e.content || e.title, 95))
      .filter(Boolean)
      .join(' | ');
    if (memStr) {
      lines.push(`  • Trí nhớ truyện liên quan: ${memStr}`);
    }
  }

  if (lines.length === 0) {
    lines.push(
      `  • Lịch sử tương tác với Main: Chưa từng nhắn DM, bình luận hay tương tác trực tiếp trên Showbiz Phone — không tự bịa ký ức thân quen giả tạo.`,
    );
  }

  return lines;
}

/**
 * Xây dựng khối ngữ cảnh Showbiz Phone gọn nhẹ (giới hạn token chặt chẽ) cho chính văn,
 * đặc biệt kích hoạt sâu khi cắt cảnh / chuyển góc nhìn (POV switch / scene cut) sang
 * idol, nghệ sĩ, streamer hoặc NPC nổi tiếng khác:
 * - Nạp toàn cảnh Showbiz Phone theo đúng khu vực địa lý (tin nóng, drama, nhạc mới + 4-bar, BXH 1–100).
 * - Truy xuất chính xác ký ức tương tác trước đó giữa Main và idol/NPC mục tiêu (DM, nhóm, MXH, bình luận nhạc, trí nhớ dài hạn).
 * - Giữ nguyên trạng thái trung thực (Mục tiêu triệu sub thay vì thứ hạng ảo) và phong thái độc lập của từng nhân vật.
 */
export function buildShowbizPovContextBlock(
  state: ArkState,
  turnIndex: number,
  options?: {
    mainSwitchCtx?: ShowbizPovMainSwitchInput;
    sceneNpcNames?: string[];
  },
): string {
  const activeComp = getStoryBoundCompanionFromState(state);
  if (!isShowbizPhoneRelevantForState(state, activeComp)) {
    return '';
  }

  const phone: ShowbizPhoneState = state.showbizPhone || {
    contacts: [],
    dmThreads: {},
    groups: [],
    posts: [],
  };
  const region: ShowbizRegionId = resolveShowbizRegion(state, phone);
  const regionMeta = getShowbizRegionMeta(region);
  const mc = resolveMainIdentityLightweight(state, activeComp, phone);

  const curTurn = state.turns[turnIndex];
  const prevTurn = turnIndex > 0 ? state.turns[turnIndex - 1] : undefined;
  const curUserText = [curTurn?.user || '', curTurn?.imageCaption || '']
    .filter(Boolean)
    .join('\n');
  const prevAiTail = compactClip(prevTurn?.assistant || '', 700);

  const isPovSwitchTurn = Boolean(
    options?.mainSwitchCtx?.isSwitched ||
      (curUserText && POV_SWITCH_CUE_RE.test(curUserText)),
  );

  // 1. Resolve Main's realistic standing (strict anti-privilege & "Mục tiêu triệu sub")
  const ytBoardRaw =
    phone.youtubeSubLeaderboard && phone.youtubeSubLeaderboard.length >= 20
      ? phone.youtubeSubLeaderboard
      : buildRegionYoutubeTop100Seeds(region);
  const ytBoardClean = ytBoardRaw.filter(
    (ch) =>
      ch.isMain ||
      !isForeignCreatorForRegion(`${ch.name} ${ch.handle} ${ch.category || ''}`, region),
  );
  const ytCutoff =
    ytBoardClean[ytBoardClean.length - 1]?.subscribers ||
    regionMeta.youtubeTop100CutoffSubs;
  const mainYtSubs =
    phone.creatorStats?.youtubeSubscribers ??
    state.player?.startingStats?.youtubeSubscribers ??
    0;
  const mainInsta =
    phone.creatorStats?.instaFollowers ??
    state.player?.startingStats?.instaFollowers ??
    0;
  const mainSpotify =
    phone.creatorStats?.spotifyMonthlyListeners ??
    state.player?.startingStats?.spotifyMonthlyListeners ??
    0;
  const mainYtRank =
    typeof phone.creatorStats?.mainYoutubeRankInTop100 === 'number' &&
    mainYtSubs >= ytCutoff
      ? phone.creatorStats.mainYoutubeRankInTop100
      : null;
  const mainMilestone = evaluateSubMilestoneStatus(mainYtSubs, ytCutoff, mainYtRank);

  // 2. Build candidate pool of Idols / Artists / Streamers / Famous NPCs to detect POV target(s)
  const targetByKey = new Map<string, ResolvedPovTarget>();
  const formerMainKeySet = new Set(
    (options?.mainSwitchCtx?.formerMainNames || [])
      .map((n) => normalizeCharacterKey(n))
      .filter(Boolean),
  );
  const switchedActiveKey = options?.mainSwitchCtx?.isSwitched
    ? normalizeCharacterKey(options.mainSwitchCtx.activeMainName)
    : '';

  const upsertCandidate = (
    name: string,
    patch: Partial<Omit<ResolvedPovTarget, 'key' | 'name'>>,
  ) => {
    const clean = String(name || '').trim();
    const key = normalizeCharacterKey(clean);
    if (!key || clean.length < 2) return;
    // Skip active MC unless switched POV explicitly targets former MC
    if (mc.keySet.has(key) && !formerMainKeySet.has(key)) return;
    const prev = targetByKey.get(key);
    const mentionedInTurn =
      prev?.explicitlyMentionedInTurn ||
      Boolean(patch.explicitlyMentionedInTurn) ||
      textMentionsNameOrHandle(curUserText, clean, patch.handle || prev?.handle);
    const isSwitchedTarget =
      Boolean(switchedActiveKey && key === switchedActiveKey) ||
      Boolean(prev?.isSwitchedPovTarget);

    targetByKey.set(key, {
      key,
      name: prev?.name || clean,
      handle: patch.handle || prev?.handle,
      role: patch.role || prev?.role,
      contact: patch.contact || prev?.contact,
      youtubeRank: patch.youtubeRank ?? prev?.youtubeRank ?? null,
      youtubeSubs: patch.youtubeSubs ?? prev?.youtubeSubs,
      spotifyRank: patch.spotifyRank ?? prev?.spotifyRank ?? null,
      followers: patch.followers ?? prev?.followers,
      sourcePriority: Math.max(prev?.sourcePriority || 0, patch.sourcePriority || 0),
      explicitlyMentionedInTurn: mentionedInTurn,
      isSwitchedPovTarget: isSwitchedTarget,
    });
  };

  for (const c of phone.contacts || []) {
    if (!c?.name?.trim()) continue;
    if (c.contactChannel === 'fan') continue;
    upsertCandidate(c.name, {
      handle: c.handle,
      role: c.role,
      contact: c,
      followers: c.followers,
      sourcePriority: 30,
    });
  }
  for (const npc of activeComp?.npcs || []) {
    if (!npc?.name?.trim()) continue;
    upsertCandidate(npc.name, {
      role: npc.role,
      sourcePriority: 25,
    });
  }
  for (const ch of ytBoardClean.slice(0, 100)) {
    if (ch.isMain || !ch.name) continue;
    // Only add chart celebrities if already in contacts OR mentioned in current turn / recent text
    const k = normalizeCharacterKey(ch.name);
    if (
      targetByKey.has(k) ||
      textMentionsNameOrHandle(curUserText, ch.name, ch.handle) ||
      textMentionsNameOrHandle(prevAiTail, ch.name, ch.handle)
    ) {
      upsertCandidate(ch.name, {
        handle: ch.handle,
        role: ch.category,
        youtubeRank: ch.rank,
        youtubeSubs: ch.subscribers,
        followers: ch.instaFollowers,
        sourcePriority: 20,
      });
    }
  }
  const spotifyGlobal = phone.spotifyCharts?.global_100 || [];
  for (const sp of spotifyGlobal.slice(0, 40)) {
    if (!sp.artist || sp.isMcTrack) continue;
    if (isForeignCreatorForRegion(`${sp.artist} ${sp.title}`, region)) continue;
    const k = normalizeCharacterKey(sp.artist);
    if (
      targetByKey.has(k) ||
      textMentionsNameOrHandle(curUserText, sp.artist)
    ) {
      upsertCandidate(sp.artist, {
        spotifyRank: sp.rank,
        sourcePriority: 18,
      });
    }
  }

  // Boost scene NPCs from isolationCtx
  const sceneKeySet = new Set(
    (options?.sceneNpcNames || [])
      .map((n) => normalizeCharacterKey(n))
      .filter(Boolean),
  );
  if (switchedActiveKey && options?.mainSwitchCtx?.activeMainName) {
    upsertCandidate(options.mainSwitchCtx.activeMainName, {
      sourcePriority: 100,
      isSwitchedPovTarget: true,
      explicitlyMentionedInTurn: true,
    });
  }

  const rankedTargets = Array.from(targetByKey.values())
    .map((t) => {
      let score = t.sourcePriority;
      if (t.isSwitchedPovTarget) score += 200;
      if (t.explicitlyMentionedInTurn) score += 120;
      if (sceneKeySet.has(t.key)) score += 60;
      if (t.contact && (phone.dmThreads?.[t.contact.id]?.length || 0) > 0) {
        score += 35;
      }
      return { target: t, score };
    })
    .filter(
      ({ target }) =>
        target.isSwitchedPovTarget ||
        target.explicitlyMentionedInTurn ||
        sceneKeySet.has(target.key),
    )
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map((x) => x.target);

  // If NOT a POV switch AND no famous NPC/idol is focused AND phone has almost no dynamic data, skip to keep prompt light
  const hasDynamicPhoneData =
    (phone.musicReleases || []).length > 0 ||
    (phone.newsArticles || []).length > 0 ||
    (phone.trendingVideos || []).length > 0 ||
    (phone.posts || []).length > 0 ||
    Object.values(phone.dmThreads || {}).some((l) => l.length > 0);
  if (!isPovSwitchTurn && rankedTargets.length === 0 && !hasDynamicPhoneData) {
    return '';
  }

  const sections: string[] = [];
  sections.push(
    isPovSwitchTurn
      ? `[ĐỒNG BỘ SHOWBIZ PHONE & KÝ ỨC KHI CẮT CẢNH / CHUYỂN GÓC NHÌN (POV) — ${regionMeta.shortLabel}]`
      : `[NHẬN THỨC BỐI CẢNH SHOWBIZ PHONE HIỆN HÀNH — ${regionMeta.shortLabel}]`,
  );

  // A. Region & Main's honest standing
  sections.push(
    `Môi trường & Thị trường: ${regionMeta.label} (báo chí/nguồn chuẩn: ${regionMeta.mediaOutlets.slice(0, 5).join(', ')}).`,
  );
  sections.push(
    `Chỉ số thực tế của Main (${mc.displayName} ${mc.handle}): Insta ${formatCompactCountDot(mainInsta)} · YouTube ${formatCompactCountDot(mainYtSubs)} (${mainMilestone.badgeLabel}) · Spotify ${formatCompactCountDot(mainSpotify)}/tháng. ${mainMilestone.inTop100 ? '' : 'TUYỆT ĐỐI KHÔNG thổi phồng thứ hạng ảo trong Top 100 cho Main khi chưa đủ mốc.'}`,
  );

  // B. Hot News / Drama / Trending (strictly region-clean, max 2+2 compact items)
  const cleanNews = (phone.newsArticles || [])
    .filter(
      (a) =>
        a?.headline &&
        !isForeignCreatorForRegion(`${a.sourceOutlet} ${a.headline}`, region),
    )
    .slice(0, 2);
  const cleanTrending = (phone.trendingVideos || [])
    .filter(
      (v) =>
        v?.title &&
        !isForeignCreatorForRegion(`${v.channelName} ${v.title}`, region),
    )
    .slice(0, 2);
  if (cleanNews.length > 0 || cleanTrending.length > 0) {
    const buzzLines: string[] = [];
    for (const a of cleanNews) {
      buzzLines.push(
        `- [Báo ${a.sourceOutlet}${a.isBreaking ? ' · NÓNG' : ''}] ${compactClip(a.headline, 95)}`,
      );
    }
    for (const v of cleanTrending) {
      buzzLines.push(
        `- [Trending #${v.rank}] "${compactClip(v.title, 70)}" — ${v.channelName} (${formatCompactCountDot(v.viewsCount)} view)`,
      );
    }
    sections.push(`Chủ đề / Drama / Tin tức đang hot trên Showbiz Phone:\n${buzzLines.join('\n')}`);
  }

  // C. Recent Music Releases & Unreleased Studio .wav files (with 4-bar lyric breakdown for NPC listening)
  const recentReleases = (phone.musicReleases || []).slice(0, 2);
  const hasRichFourBarLyrics = recentReleases.some((r) => Boolean(r.lyrics?.trim()));
  if (recentReleases.length > 0) {
    sections.push(
      `Nhạc mới phát hành gần đây (đính kèm file .wav & phân đoạn lyric từng 4 bar cho NPC nghe):\n${recentReleases.map(formatReleaseCompactLine).join('\n')}`,
    );
  }
  const unreleasedWavs = (phone.economy?.studioWavFiles || [])
    .filter((w) => !w.releasedToDistro)
    .slice(0, 1);
  if (unreleasedWavs.length > 0) {
    const w = unreleasedWavs[0];
    const wavBars = w.lyrics?.trim() ? formatFourBarSegmentsForPrompt(w.lyrics, 3) : '';
    sections.push(
      `Bản thu .wav mới trong Phòng thu Studio:\n- ${w.fileName} ("${w.title}" · ${w.genre} · Chất lượng ${w.audioQualityScore}/100 · Mix: ${w.mixStatus === 'mixed' ? 'Đã mix' : 'Thô'} / Master: ${w.masterStatus === 'mastered' ? 'Đã master' : 'Chưa'} / Phối khí: ${w.arrangementStatus === 'arranged' ? 'Hoàn chỉnh' : 'Nháp'})${wavBars ? `\n${wavBars}` : ''}`,
    );
  }

  // D. Compact Chart Leaders Snapshot (YouTube 1-100 & Spotify)
  const topYtStr = ytBoardClean
    .filter((c) => !c.isMain)
    .slice(0, 3)
    .map((c) => `#${c.rank} ${c.name} (${formatCompactCountDot(c.subscribers)})`)
    .join(', ');
  const topSpStr = spotifyGlobal
    .filter((s) => !isForeignCreatorForRegion(`${s.artist} ${s.title}`, region))
    .slice(0, 3)
    .map((s) => `#${s.rank} "${s.title}" - ${s.artist}`)
    .join(', ');
  if (topYtStr || topSpStr) {
    sections.push(
      `Diễn biến BXH khu vực: YouTube (${topYtStr || 'Top 100'})${topSpStr ? ` | Spotify Global (${topSpStr})` : ''}.`,
    );
  }

  // E. Per-target Idol / Artist / Streamer / NPC Profile & Prior Interaction Memory
  if (rankedTargets.length > 0) {
    const targetBlocks: string[] = [];
    const charStates = state.memory?.characterStates || [];
    const compNpcs = activeComp?.npcs || [];

    for (const t of rankedTargets) {
      const st = charStates.find((s) => normalizeCharacterKey(s.name) === t.key);
      const compNpc = compNpcs.find((n) => normalizeCharacterKey(n.name) === t.key);

      const estSubs =
        t.youtubeSubs ??
        (t.followers ? Math.round(t.followers * 0.36) : 0);
      const tMilestone = evaluateSubMilestoneStatus(
        estSubs,
        ytCutoff,
        t.youtubeRank ?? null,
      );
      const standingParts = [
        t.role || compNpc?.role || '',
        t.followers ? `IG ${formatCompactCountDot(t.followers)}` : '',
        estSubs > 0 ? `YT ${formatCompactCountDot(estSubs)} (${tMilestone.badgeLabel})` : '',
        t.spotifyRank ? `Spotify #${t.spotifyRank}` : '',
      ].filter(Boolean);

      const stateParts = [
        st?.location ? `Vị trí: ${compactClip(st.location, 45)}` : '',
        st?.mood ? `Tâm trạng: ${compactClip(st.mood, 40)}` : '',
        st?.status ? `Trạng thái: ${compactClip(st.status, 55)}` : '',
        compNpc?.personality ? `Tính cách: ${compactClip(compNpc.personality, 65)}` : '',
      ].filter(Boolean);

      const header = `- ${t.name}${t.handle ? ` (${t.handle})` : ''}${t.isSwitchedPovTarget ? ' [POV ĐANG CẮT CẢNH]' : ''}${standingParts.length ? ` — ${standingParts.join(' · ')}` : ''}${stateParts.length ? `\n  • Bối cảnh riêng: ${stateParts.join(' | ')}` : ''}`;
      const memLines = collectMainNpcInteractionMemory(state, phone, t, mc);
      targetBlocks.push(`${header}\n${memLines.join('\n')}`);
    }

    sections.push(
      `Hồ sơ & Ký ức tương tác trước đó với Idol / Nghệ sĩ / Streamer / NPC trong cảnh:\n${targetBlocks.join('\n')}`,
    );
  }

  // F. Independent POV & Continuity Rules
  sections.push(
    [
      'Quy tắc nhập vai khi cắt cảnh / chuyển góc nhìn Showbiz:',
      `- Thế giới vận hành độc lập theo đúng khu vực ${regionMeta.shortLabel}: Idol/nghệ sĩ/streamer có lịch trình, cá tính, vị thế và câu chuyện riêng (tour, thu âm, stream, báo chí) — KHÔNG viết như thể mọi suy nghĩ hay cuộc trò chuyện của họ đều xoay quanh Main.`,
      '- Nối tiếp ký ức tự nhiên: Nếu ở trên có lịch sử DM, chat nhóm, bình luận MXH/nhạc hoặc trí nhớ truyện với Main, nhân vật ĐƯỢC PHÉP nhớ chính xác chi tiết đó (ví dụ đã đọc DM, thấy Main comment vào bài/track, ấn tượng 4-bar lyric hoặc còn bận/tò mò/khó chịu theo đúng độ thân thiết) mà không tự mâu thuẫn.',
      '- QUY TẮC NPC NGHE NHẠC TỪNG 4 BAR: Khi cắt cảnh sang các NPC / Idol / Producer / Fan đang nghe bài hát hoặc file .wav của Main, hãy để họ nghe và phản hồi tuần tự theo từng đoạn lyric 4 bar (4 bar #1 → 4 bar #2 → 4 bar #3...), trích dẫn tự nhiên câu chữ thật trong lyric cùng cảm nhận về chất lượng thu âm/mix/master.',
      '- Nếu chưa có tương tác trước đó và Main vẫn ở giai đoạn Mục tiêu triệu sub / Ngoài Top 100, tuyệt đối không cho siêu sao tự nhiên biết rõ hay săn đón Main vô lý.',
    ].join('\n'),
  );

  // Enforce token/char cap while preserving 4-bar lyric segments when present
  const joined = sections.join('\n\n');
  const MAX_SHOWBIZ_POV_CHARS = hasRichFourBarLyrics || unreleasedWavs.length > 0 ? 2750 : 1950;
  if (joined.length <= MAX_SHOWBIZ_POV_CHARS) {
    return joined;
  }
  return `${joined.slice(0, MAX_SHOWBIZ_POV_CHARS - 20).trim()}\n[...đã rút gọn]`;
}
