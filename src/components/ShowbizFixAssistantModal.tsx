import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bot,
  CheckCircle2,
  DatabaseZap,
  FilterX,
  Globe2,
  MessageSquareText,
  Newspaper,
  RefreshCw,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ArkState,
  ShowbizFixChatMessage,
  ShowbizPhoneContact,
  ShowbizPhoneState,
  ShowbizRegionId,
} from '../types/ark';
import {
  callAiJsonOrTextDetailed,
  DEFAULT_PROXY_MODEL,
  stripStoryPlanningAndMeta,
} from '../utils/api';
import { normalizeCharacterKey } from '../utils/characterUtils';
import {
  formatCompactCountDot,
  formatUsdStandard,
} from '../utils/currencyFormat';
import {
  ensureShowbizEconomyState,
  refreshShowbizChartsAndMarket,
  syncCharacterAssetsIntoEconomy,
} from '../utils/showbizEconomy';
import {
  evaluateMainShowbizFame,
  refreshShowbizNewsWithAi,
  refreshShowbizTrendingWithAi,
  syncYoutubeSubLeaderboard,
} from '../utils/showbizMediaEngine';
import {
  addEntriesToBlockedShowbizNames,
  buildBlockedShowbizKeySet,
  buildShowbizPhoneEffectiveState,
  buildShowbizProtectedMainKeys,
  buildShowbizWorkTitleKeys,
  cleanJunkShowbizContacts,
  cleanJunkShowbizPosts,
  getShowbizMcProfile,
  isBlockedShowbizContact,
  parseShowbizJsonSafe,
  remapShowbizPhoneContactIds,
  resolveShowbizPhoneRuntimeSummary,
  syncShowbizContactsFromCurrentSave,
} from '../utils/showbizPhone';
import {
  buildRegionSpotifyCharts,
  getShowbizRegionMeta,
  isForeignCreatorForRegion,
  resolveShowbizRegion,
  runShowbizDiagnostics,
  SHOWBIZ_REGION_OPTIONS,
  STARTING_FAME_PRESETS,
  type ShowbizDiagnosticItem,
} from '../utils/showbizRegionEngine';
import { normalizeShowbizPhoneState } from '../utils/storage';
import { CurrencyInput } from './CurrencyInput';

interface ShowbizFixAssistantModalProps {
  open: boolean;
  onClose: () => void;
  state: ArkState;
  phone: ShowbizPhoneState;
  onUpdatePhone: (
    updater: (prev: ShowbizPhoneState) => ShowbizPhoneState,
  ) => void;
  onShowBanner?: (text: string, type?: 'info' | 'err') => void;
}

type QuickMaintenanceId =
  | 'resync_charts_100'
  | 'filter_foreign_artists'
  | 'reset_world_news'
  | 'fix_skewed_data';

type FixActionId = ShowbizDiagnosticItem['id'] | QuickMaintenanceId | 'all';

type StructuredFixAction =
  | { type: 'DELETE_CONTACTS'; names: string[] }
  | { type: 'ADD_TO_BLOCKLIST'; names: string[] }
  | { type: 'CLEAN_NON_ARTISTS' }
  | { type: 'SYNC_ACTIVE_ARTISTS' };

interface ApplyFixResult {
  region: ShowbizRegionId;
  regionLabel: string;
  summaryLabel: string;
  executedActions: FixActionId[];
  executedStructuredActions: StructuredFixAction['type'][];
  contactsBefore: number;
  contactsAfter: number;
  deletedContactNames: string[];
  addedBlockedNames: string[];
  cleanedNonArtistsCount: number;
  syncedAddedArtistsCount: number;
  removedContacts: number;
  removedPosts: number;
  youtubeCount: number;
  billboardCount: number;
  regionalCount: number;
  spotifyGlobalCount: number;
  spotifyRegionalCount: number;
  spotifyViralCount: number;
  newsCount: number;
  personalBalanceUsd: number;
  resolvedWarnings: ShowbizDiagnosticItem[];
  remainingIssues: ShowbizDiagnosticItem[];
}

interface AiFixPlanPayload {
  mode?: 'repair' | 'diagnose_only' | 'out_of_scope' | string;
  actions?: string[];
  structuredActions?: Array<{ type?: string; names?: unknown }>;
  targetRegion?: string | null;
  identified?: string;
  reply?: string;
  nextStep?: string;
}

const VALID_FIX_ACTION_SET = new Set<FixActionId>([
  'all',
  'resync_charts_100',
  'filter_foreign_artists',
  'reset_world_news',
  'fix_skewed_data',
  'region_mismatch',
  'chart_privilege_or_size',
  'spotify_missing',
  'currency_assets',
  'junk_data',
  'news_balance',
]);

const VALID_REGION_SET = new Set<ShowbizRegionId>(
  SHOWBIZ_REGION_OPTIONS.map((o) => o.id),
);

const FIX_CHAT_QUICK_PROMPTS = [
  'Lọc sạch tên rác & đồ vật trong danh bạ',
  'Đồng bộ lại nghệ sĩ thật từ truyện',
  'Sửa hết các cảnh báo chấm than vàng giúp mình',
  'Spotify đang 0/100 và BXH chưa đủ 100 vị trí',
  'Tin tức toàn xoay quanh Main & lỗi tiền tệ',
];

function buildWelcomeFixMessage(
  regionShort: string,
  issueCount: number,
  contactsCount: number,
  blockedCount: number,
): ShowbizFixChatMessage {
  return {
    id: 'fix_welcome',
    role: 'assistant',
    text:
      issueCount > 0
        ? `Xin chào! Trợ lý đang theo dõi bối cảnh ${regionShort} (${contactsCount} liên hệ, ${blockedCount} tên đã chặn, ${issueCount} cảnh báo). Bạn có thể yêu cầu trực tiếp như "xóa Lexus LX, Wav LAB", "lọc sạch tên rác trong danh bạ", "đồng bộ nghệ sĩ thật từ truyện" hoặc "sửa hết cảnh báo" — mình sẽ thực thi trực tiếp vào state game và lưu vĩnh viễn.`
        : `Xin chào! Bối cảnh ${regionShort} đang ổn định (${contactsCount} liên hệ, ${blockedCount} tên đã chặn, 0 cảnh báo). Bạn có thể nhắn bất kỳ yêu cầu sửa danh bạ, chặn tên rác, đồng bộ nghệ sĩ, BXH hay tin tức — lịch sử chat sẽ luôn được lưu lại.`,
    badges: [
      regionShort,
      `${contactsCount} liên hệ`,
      `${issueCount} cảnh báo`,
    ],
    createdAt: Date.now(),
  };
}

function parseStructuredActionsFromPayload(
  rawList: AiFixPlanPayload['structuredActions'],
): StructuredFixAction[] {
  if (!Array.isArray(rawList)) return [];
  const out: StructuredFixAction[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const kind = String(item.type || '').trim().toUpperCase();
    const rawNames = Array.isArray(item.names)
      ? item.names
          .map((n) => String(n || '').trim())
          .filter((n) => n.length >= 2)
          .slice(0, 40)
      : [];
    if (kind === 'DELETE_CONTACTS' && rawNames.length > 0) {
      out.push({ type: 'DELETE_CONTACTS', names: rawNames });
    } else if (kind === 'ADD_TO_BLOCKLIST' && rawNames.length > 0) {
      out.push({ type: 'ADD_TO_BLOCKLIST', names: rawNames });
    } else if (kind === 'CLEAN_NON_ARTISTS') {
      out.push({ type: 'CLEAN_NON_ARTISTS' });
    } else if (kind === 'SYNC_ACTIVE_ARTISTS') {
      out.push({ type: 'SYNC_ACTIVE_ARTISTS' });
    }
  }
  return out;
}

function matchContactByTargetName(
  contact: ShowbizPhoneContact,
  targetName: string,
): boolean {
  const cleanTarget = String(targetName || '').trim();
  if (!cleanTarget) return false;
  const tLower = cleanTarget.toLowerCase();
  const cNameLower = (contact.name || '').trim().toLowerCase();
  const cHandleLower = (contact.handle || '').trim().toLowerCase();
  if (cNameLower === tLower || cHandleLower === tLower) return true;
  const tKey = normalizeCharacterKey(cleanTarget.replace(/^@+/, ''));
  const cKey = normalizeCharacterKey(contact.name || '');
  const hKey = normalizeCharacterKey((contact.handle || '').replace(/^@+/, ''));
  if (tKey && (cKey === tKey || hKey === tKey)) return true;
  if (tKey.length >= 3 && (cKey.includes(tKey) || tKey.includes(cKey) && cKey.length >= 3)) {
    return true;
  }
  return false;
}

function extractExplicitNamesFromCommand(
  text: string,
  existingContacts: ShowbizPhoneContact[],
): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  const pushName = (val: string) => {
    const clean = val.trim().replace(/^["'“”‘’`]+|["'“”‘’`]+$/g, '').trim();
    if (!clean || clean.length < 2 || clean.length > 60) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    found.push(clean);
  };

  const lowerText = text.toLowerCase();
  const normText = normalizeCharacterKey(text);
  // 1. Khớp trực tiếp tên/handle đang tồn tại trong danh bạ
  for (const c of existingContacts) {
    const cn = (c.name || '').trim();
    const ch = (c.handle || '').trim();
    const cnNorm = normalizeCharacterKey(cn);
    if (cn.length >= 2 && (lowerText.includes(cn.toLowerCase()) || (cnNorm.length >= 3 && normText.includes(cnNorm)))) {
      pushName(cn);
      continue;
    }
    if (ch.length >= 3 && lowerText.includes(ch.toLowerCase())) {
      pushName(cn || ch);
    }
  }

  // 2. Bắt chuỗi trong dấu ngoặc kép "..." hoặc '...'
  const quoteRe = /["“”'‘’]([^"“”'‘’]{2,56})["“”'‘’]/g;
  let qm: RegExpExecArray | null;
  while ((qm = quoteRe.exec(text)) !== null) {
    pushName(qm[1] || '');
  }

  // 3. Nếu chưa khớp, thử tách cụm sau động từ xóa/chặn (VD: "xóa Lexus LX, Wav LAB khỏi danh bạ")
  if (found.length === 0) {
    const cmdMatch = text.match(
      /(?:xóa|xoá|gỡ|bỏ|chặn|block|delete|remove)\s+(?:liên\s+hệ\s+|tên\s+)?(.+?)(?:\s+(?:khỏi|ra\s+khỏi|trong|giúp|dùm|nhé|nha|đi)|$)/i,
    );
    if (cmdMatch?.[1]) {
      const segs = cmdMatch[1]
        .split(/[,;/\n]+|\s+(?:và|với|&)\s+/i)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2 && !/^(tên\s+rác|đồ\s+vật|rác|hết|tất\s+cả|toàn\s+bộ|danh\s+bạ|nghệ\s+sĩ\s+ngoại\s+lai)$/i.test(s));
      for (const s of segs) pushName(s);
    }
  }

  return found;
}

function resolveFixAssistantSecondaryRuntime(state: ArkState): {
  effectiveState: ArkState;
  model: string;
  isReady: boolean;
} {
  const effectiveState = buildShowbizPhoneEffectiveState(state);
  const runtime = resolveShowbizPhoneRuntimeSummary(state.config);
  const cfg = state.config;
  const flashOrSecondaryModel = (
    cfg?.showbizPhoneConfig?.model ||
    cfg?.taskModels?.showbizPhone ||
    cfg?.taskModels?.utility ||
    cfg?.taskModels?.suggestions ||
    runtime.effectiveModel ||
    cfg?.model ||
    DEFAULT_PROXY_MODEL
  ).trim();
  const isReady = Boolean(effectiveState.config.proxyUrl?.trim());
  return {
    effectiveState: {
      ...effectiveState,
      config: {
        ...effectiveState.config,
        model: flashOrSecondaryModel,
        taskModels: {
          ...(effectiveState.config.taskModels || {}),
          showbizPhone: flashOrSecondaryModel,
        },
      },
    },
    model: flashOrSecondaryModel,
    isReady,
  };
}

function stripModelThinking(raw: string): string {
  return String(raw || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<thought>[\s\S]*?<\/thought>/gi, '')
    .trim();
}

function detectExplicitRegionSwitch(raw: string): ShowbizRegionId | null {
  const s = raw.toLowerCase();
  const wantsSwitch =
    /(chuyển|đổi|đặt|set|sang|về vùng|về khu vực|dùng vùng|bối cảnh)/i.test(s);
  if (!wantsSwitch) return null;
  if (/(hàn quốc|han quoc|k-?pop|seoul|melon)/i.test(s)) return 'kpop_korea';
  if (/(việt nam|viet nam|v-?pop|hà nội|sài gòn|tp\.?hcm)/i.test(s))
    return 'vpop_vietnam';
  if (/(nhật bản|nhat ban|j-?pop|tokyo|oricon)/i.test(s)) return 'jpop_japan';
  if (/(bờ đông|east coast|new york|nyc|atlanta)/i.test(s))
    return 'us_east_global';
  if (/(bờ tây|west coast|los angeles|california|\bla\b|hollywood)/i.test(s))
    return 'us_west_global';
  if (/(anh quốc|uk|london|châu âu|europe)/i.test(s)) return 'uk_europe';
  if (/(quốc tế|global|toàn cầu|us-global)/i.test(s))
    return 'global_international';
  return null;
}

function inferFixActionsFromUserText(
  text: string,
  liveDiags: ShowbizDiagnosticItem[],
  existingContacts: ShowbizPhoneContact[],
): {
  actions: FixActionId[];
  structuredActions: StructuredFixAction[];
  labels: string[];
  explicitRegion: ShowbizRegionId | null;
  isStatusOnly: boolean;
  wantsRepair: boolean;
  mentionsMelon: boolean;
} {
  const lower = text.toLowerCase();
  const explicitRegion = detectExplicitRegionSwitch(text);
  const mentionsYellowWarn =
    /(chấm than|cảnh báo|vàng|chưa đủ 100|0\/100|20\/100|30\/100|thiếu vị trí|bù đủ|lấp đủ|sửa hết|fix hết|xử lý hết|toàn bộ|tất cả)/i.test(
      lower,
    );
  const mentionsCurrency =
    /(tiền|dấu chấm|dấu phẩy|số dư|nan|tài sản|garage|bđs|bất động sản|ngân hàng|catalog|lệch số|định dạng tiền)/i.test(
      lower,
    );
  const mentionsForeign =
    /(ngoại lai|lạc vùng|nghệ sĩ việt|lạc hệ|nhiễu)/i.test(lower);
  const mentionsCleanJunkContacts =
    /(lọc\s+sạch|lọc\s+tên\s+rác|tên\s+rác|đồ\s+vật|tên\s+xe|phòng\s+thu|không\s+phải\s+người|dọn\s+danh\s+bạ|dọn\s+rác|rác\s+trong\s+danh\s+bạ|tên\s+lạ)/i.test(
      lower,
    );
  const mentionsSyncArtists =
    /(đồng\s+bộ\s+lại\s+(?:danh\s+bạ|nghệ\s+sĩ|npc)|đồng\s+bộ\s+nghệ\s+sĩ|sync\s+nghệ\s+sĩ|cập\s+nhật\s+nghệ\s+sĩ\s+từ\s+truyện|quét\s+lại\s+nghệ\s+sĩ)/i.test(
      lower,
    );
  const mentionsDeleteContactVerb =
    /(xóa|xoá|gỡ|bỏ|delete|remove)/i.test(lower) && !/(lịch\s+sử\s+chat)/i.test(lower);
  const mentionsBlockVerb = /(chặn|block|cấm\s+thêm\s+lại|không\s+cho\s+hiện\s+lại)/i.test(lower);
  const mentionsMelon = /(melon|k-?pop|hàn quốc|han quoc)/i.test(lower);
  const mentionsSpotify = /(spotify|viral 50|global 100|0\/100)/i.test(lower);
  const mentionsCharts =
    /(bxh|chart|top 100|top 50|melon|billboard|spotify|youtube|nhét main|ưu tiên|hạng ảo|triệu sub|sub|bảng xếp hạng|thiếu bài|lệch vùng|chưa đủ 100|20\/100|30\/100)/i.test(
      lower,
    );
  const mentionsNews =
    /(tin tức|báo chí|trending|xoay quanh main|thế giới|news|video hot)/i.test(
      lower,
    );
  const explicitFixVerb =
    /(sửa|fix|vá|khởi tạo|bù đủ|lấp đủ|đồng bộ|làm sạch|lọc|dọn|xóa|xoá|chặn|block|tái thiết lập|reset|chỉnh lại|cập nhật lại|xử lý)/i.test(
      lower,
    );
  const asksExplainOnly =
    /(giải thích|tại sao|vì sao|là gì|xem lại trạng thái|kiểm tra xem|ổn chưa|còn lỗi gì)/i.test(
      lower,
    ) && !explicitFixVerb;

  const structuredActions: StructuredFixAction[] = [];
  const actions: FixActionId[] = [];
  const labels: string[] = [];

  if (mentionsDeleteContactVerb || mentionsBlockVerb) {
    const targetNames = extractExplicitNamesFromCommand(text, existingContacts);
    if (targetNames.length > 0) {
      if (mentionsDeleteContactVerb) {
        structuredActions.push({ type: 'DELETE_CONTACTS', names: targetNames });
        labels.push(`Xóa & chặn khỏi danh bạ: ${targetNames.join(', ')}`);
      } else {
        structuredActions.push({ type: 'ADD_TO_BLOCKLIST', names: targetNames });
        labels.push(`Thêm vào danh sách chặn: ${targetNames.join(', ')}`);
      }
    }
  }
  if (mentionsCleanJunkContacts) {
    structuredActions.push({ type: 'CLEAN_NON_ARTISTS' });
    labels.push('Lọc sạch tên rác / đồ vật / xe / thực thể không phải nghệ sĩ');
  }
  if (mentionsSyncArtists) {
    structuredActions.push({ type: 'SYNC_ACTIVE_ARTISTS' });
    labels.push('Đồng bộ lại nghệ sĩ & nhân vật Showbiz thật từ truyện');
  }

  const isStatusOnly =
    asksExplainOnly &&
    structuredActions.length === 0 &&
    !explicitRegion &&
    !mentionsYellowWarn &&
    !mentionsCurrency &&
    !mentionsForeign &&
    !mentionsCharts &&
    !mentionsNews;

  if (explicitRegion) {
    labels.push(
      `Đổi khu vực mặc định sang ${getShowbizRegionMeta(explicitRegion).shortLabel}`,
    );
    actions.push('all');
  }
  if (mentionsYellowWarn) {
    const activeWarnIds = liveDiags
      .filter((d) => d.severity !== 'ok')
      .map((d) => d.id);
    labels.push(
      activeWarnIds.length > 0
        ? `Xử lý ${activeWarnIds.length} cảnh báo chấm than vàng/đỏ đang hiển thị`
        : 'Đồng bộ lại toàn bộ dữ liệu & BXH 1–100',
    );
    actions.push(activeWarnIds.length > 0 ? 'all' : 'resync_charts_100');
    actions.push('resync_charts_100', 'spotify_missing');
  }
  if (mentionsCharts) {
    labels.push(
      mentionsMelon
        ? 'BXH 1–100 & nguồn chart Melon · Hàn Quốc / chống ưu tiên Main'
        : 'BXH 1–100 (YouTube / Billboard / Khu vực / Spotify) & chống nhét Main',
    );
    actions.push('resync_charts_100', 'spotify_missing');
  }
  if (mentionsSpotify) {
    actions.push('spotify_missing');
  }
  if (mentionsForeign) {
    labels.push('Nghệ sĩ / kênh / bài đăng ngoại lai lệch khu vực');
    actions.push('filter_foreign_artists');
  }
  if (mentionsCurrency) {
    labels.push('Định dạng tiền tệ, số dư âm/NaN & đồng bộ tài sản cá nhân');
    actions.push('fix_skewed_data');
  }
  if (mentionsNews) {
    labels.push('Tin tức Showbiz & Trending quá xoay quanh Main');
    actions.push('reset_world_news');
  }

  const wantsRepair =
    !isStatusOnly &&
    (explicitFixVerb || actions.length > 0 || structuredActions.length > 0);

  return {
    actions: Array.from(new Set(actions)),
    structuredActions,
    labels,
    explicitRegion,
    isStatusOnly,
    wantsRepair,
    mentionsMelon,
  };
}

export const ShowbizFixAssistantModal: React.FC<ShowbizFixAssistantModalProps> =
  React.memo(({ open, onClose, state, phone, onUpdatePhone, onShowBanner }) => {
    const [tab, setTab] = useState<'diagnostics' | 'calibrate'>('diagnostics');
    const [busyAction, setBusyAction] = useState<string | null>(null);
    const [chatInput, setChatInput] = useState('');
    const [chatBusy, setChatBusy] = useState(false);
    const chatScrollRef = useRef<HTMLDivElement | null>(null);

    const activeRegion = useMemo(
      () => resolveShowbizRegion(state, phone),
      [state, phone],
    );
    const fame = useMemo(
      () => evaluateMainShowbizFame(state, phone),
      [state, phone],
    );
    const diagnostics = useMemo(
      () => runShowbizDiagnostics(state, phone),
      [state, phone],
    );

    const [selectedRegion, setSelectedRegion] =
      useState<ShowbizRegionId>(activeRegion);
    const [instaDraft, setInstaDraft] = useState<number>(fame.instaFollowers);
    const [ytDraft, setYtDraft] = useState<number>(fame.youtubeSubscribers);
    const [spDraft, setSpDraft] = useState<number>(
      fame.spotifyMonthlyListeners,
    );

    const issueCount = useMemo(
      () => diagnostics.filter((d) => d.severity !== 'ok').length,
      [diagnostics],
    );

    const regionShortLabel = useMemo(
      () => getShowbizRegionMeta(activeRegion).shortLabel,
      [activeRegion],
    );

    const welcomeMessage = useMemo(
      () =>
        buildWelcomeFixMessage(
          regionShortLabel,
          issueCount,
          phone.contacts?.length || 0,
          phone.blockedShowbizNames?.length || 0,
        ),
      [
        regionShortLabel,
        issueCount,
        phone.contacts?.length,
        phone.blockedShowbizNames?.length,
      ],
    );

    const persistedHistory = phone.assistantChatHistory;
    const chatMessages: ShowbizFixChatMessage[] = useMemo(() => {
      if (Array.isArray(persistedHistory) && persistedHistory.length > 0) {
        return persistedHistory;
      }
      return [welcomeMessage];
    }, [persistedHistory, welcomeMessage]);

    const appendPersistedChatMessages = (
      newMessages: ShowbizFixChatMessage[],
    ) => {
      if (newMessages.length === 0) return;
      onUpdatePhone((prev) => {
        const base =
          Array.isArray(prev.assistantChatHistory) &&
          prev.assistantChatHistory.length > 0
            ? prev.assistantChatHistory
            : [welcomeMessage];
        return {
          ...prev,
          assistantChatHistory: [...base, ...newMessages].slice(-50),
        };
      });
    };

    const handleClearChatHistory = () => {
      onUpdatePhone((prev) => ({
        ...prev,
        assistantChatHistory: [],
      }));
      onShowBanner?.('Đã xóa lịch sử chat Trợ lý sửa lỗi Showbiz.', 'info');
    };

    const secondaryRuntime = useMemo(
      () => resolveFixAssistantSecondaryRuntime(state),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [
        state.config.proxyUrl,
        state.config.proxyKey,
        state.config.model,
        state.config.apiProtocol,
        state.config.useServerProxy,
        state.config.taskModels,
        state.config.showbizPhoneConfig,
      ],
    );

    useEffect(() => {
      setSelectedRegion(activeRegion);
    }, [activeRegion]);

    useEffect(() => {
      if (!open) return;
      const el = chatScrollRef.current;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    }, [chatMessages, open, tab]);

    if (!open) return null;

    const applyFixActions = async (
      rawActionIds: FixActionId[],
      targetRegionOverride?: ShowbizRegionId,
      options?: {
        silentBanner?: boolean;
        busyKey?: string;
        structuredActions?: StructuredFixAction[];
      },
    ): Promise<ApplyFixResult | null> => {
      if (busyAction) return null;
      const actionIds = Array.from(
        new Set(
          rawActionIds.filter((a): a is FixActionId =>
            VALID_FIX_ACTION_SET.has(a),
          ),
        ),
      );
      const structuredActions = options?.structuredActions || [];
      if (actionIds.length === 0 && structuredActions.length === 0) return null;

      const hasAction = (...ids: FixActionId[]) =>
        ids.some((candidate) => actionIds.includes(candidate));
      const busyKey =
        options?.busyKey || actionIds[0] || structuredActions[0]?.type || 'fix';

      setBusyAction(busyKey);
      try {
        const mc = getShowbizMcProfile(state);
        const region = targetRegionOverride || activeRegion;
        const regionLabel = getShowbizRegionMeta(region).shortLabel;
        const protectedMainKeys = buildShowbizProtectedMainKeys(state);
        const extraWorkTitleKeys = buildShowbizWorkTitleKeys(phone);

        const beforeDiagnostics = runShowbizDiagnostics(state, phone);
        const beforeIssueMap = new Map(
          beforeDiagnostics
            .filter((d) => d.severity !== 'ok')
            .map((d) => [d.id, d]),
        );

        let rebuiltNews = phone.newsArticles;
        let rebuiltTrending = phone.trendingVideos;

        const needsNewsRebuild = hasAction(
          'all',
          'news_balance',
          'region_mismatch',
          'reset_world_news',
          'filter_foreign_artists',
        );

        if (needsNewsRebuild) {
          // Chạy chế độ cục bộ tức thì (không đụng state.turns, không tạo độ trễ AI)
          const offlineState: ArkState = {
            ...state,
            config: {
              ...state.config,
              proxyKey: '',
              proxyUrl: '',
              showbizPhoneConfig: undefined,
            },
          };
          const phoneForRegion: ShowbizPhoneState = {
            ...phone,
            activeRegion: region,
          };
          const [newsRes, trRes] = await Promise.all([
            refreshShowbizNewsWithAi(offlineState, phoneForRegion),
            refreshShowbizTrendingWithAi(offlineState, phoneForRegion),
          ]);
          rebuiltNews = newsRes.articles;
          rebuiltTrending = trRes.items;
        }

        const now = Date.now();

        const computePatchedPhone = (prev: ShowbizPhoneState) => {
          let next: ShowbizPhoneState = {
            ...prev,
            activeRegion: region,
          };
          const contactsBefore = (prev.contacts || []).length;
          let removedContacts = 0;
          let removedPosts = 0;
          const deletedContactNames: string[] = [];
          const addedBlockedNames: string[] = [];
          let cleanedNonArtistsCount = 0;
          let syncedAddedArtistsCount = 0;
          const executedStructuredActions: StructuredFixAction['type'][] = [];
          let summaryLabel = `Đã áp dụng bản vá ngoài mạch truyện (${regionLabel}).`;

          // 0. Thực thi các hành động có cấu trúc trực tiếp trên danh bạ & blocklist (DELETE_CONTACTS, ADD_TO_BLOCKLIST, CLEAN_NON_ARTISTS, SYNC_ACTIVE_ARTISTS)
          for (const sAct of structuredActions) {
            if (sAct.type === 'DELETE_CONTACTS' || sAct.type === 'ADD_TO_BLOCKLIST') {
              executedStructuredActions.push(sAct.type);
              const targetNames = sAct.names || [];
              const matchedContacts = (next.contacts || []).filter((c) =>
                targetNames.some((tName) => matchContactByTargetName(c, tName)),
              );
              const matchedIdSet = new Set(matchedContacts.map((c) => c.id));
              const entriesToBlock: string[] = [...targetNames];
              for (const mcItem of matchedContacts) {
                deletedContactNames.push(mcItem.name);
                entriesToBlock.push(mcItem.name);
                if (mcItem.handle) entriesToBlock.push(mcItem.handle);
              }
              const nextBlocked = addEntriesToBlockedShowbizNames(
                next.blockedShowbizNames,
                entriesToBlock,
              );
              for (const tn of targetNames) {
                if (!addedBlockedNames.includes(tn)) addedBlockedNames.push(tn);
              }
              const nextDm = { ...(next.dmThreads || {}) };
              for (const id of matchedIdSet) {
                delete nextDm[id];
              }
              const nextGroups = (next.groups || []).map((g) => ({
                ...g,
                memberIds: g.memberIds.filter((id) => !matchedIdSet.has(id)),
              }));
              const blockedKeySetNow = buildBlockedShowbizKeySet(nextBlocked);
              const remainingContacts = (next.contacts || []).filter(
                (c) =>
                  !matchedIdSet.has(c.id) &&
                  !isBlockedShowbizContact(c.name, c.handle, blockedKeySetNow),
              );
              removedContacts += Math.max(
                0,
                (next.contacts || []).length - remainingContacts.length,
              );
              next = {
                ...next,
                contacts: remainingContacts,
                dmThreads: nextDm,
                groups: nextGroups,
                blockedShowbizNames: nextBlocked,
              };
            } else if (sAct.type === 'CLEAN_NON_ARTISTS') {
              executedStructuredActions.push('CLEAN_NON_ARTISTS');
              const blockedSetNow = buildBlockedShowbizKeySet(
                next.blockedShowbizNames,
              );
              const beforeC = (next.contacts || []).length;
              const beforeP = (next.posts || []).length;
              const cleanC = cleanJunkShowbizContacts(
                next.contacts || [],
                mc.realName,
                {
                  extraWorkTitleKeys,
                  blockedKeys: blockedSetNow,
                },
              );
              const remapped = remapShowbizPhoneContactIds(
                next,
                cleanC.contacts,
                cleanC.mergedIdMap,
              );
              const cleanP = cleanJunkShowbizPosts(remapped.posts || [], {
                protectedMainKeys,
                extraWorkTitleKeys,
              });
              const removedNow = Math.max(0, beforeC - cleanC.contacts.length);
              cleanedNonArtistsCount += removedNow;
              removedContacts += removedNow;
              removedPosts += Math.max(0, beforeP - cleanP.posts.length);
              for (const rName of cleanC.removedNames) {
                if (!deletedContactNames.includes(rName)) {
                  deletedContactNames.push(rName);
                }
              }
              next = {
                ...remapped,
                posts: cleanP.posts,
                ...(cleanC.removedNames.length > 0
                  ? {
                      blockedShowbizNames: addEntriesToBlockedShowbizNames(
                        remapped.blockedShowbizNames,
                        cleanC.removedNames,
                      ),
                    }
                  : {}),
              };
            } else if (sAct.type === 'SYNC_ACTIVE_ARTISTS') {
              executedStructuredActions.push('SYNC_ACTIVE_ARTISTS');
              const synced = syncShowbizContactsFromCurrentSave(state, next);
              syncedAddedArtistsCount += synced.addedCount;
              cleanedNonArtistsCount += synced.removedJunkCount;
              removedContacts += synced.removedJunkCount;
              next = {
                ...synced.nextPhone,
                blockedShowbizNames:
                  next.blockedShowbizNames ?? synced.nextPhone.blockedShowbizNames,
                assistantChatHistory:
                  prev.assistantChatHistory ?? next.assistantChatHistory,
              };
            }
          }

          // 1. Dọn rác danh bạ, bài đăng & nghệ sĩ ngoại lai
          if (
            hasAction(
              'all',
              'junk_data',
              'filter_foreign_artists',
              'fix_skewed_data',
              'region_mismatch',
            )
          ) {
            const beforeC = (next.contacts || []).length;
            const beforeP = (next.posts || []).length;
            const cleanC = cleanJunkShowbizContacts(
              next.contacts || [],
              mc.realName,
              {
                extraWorkTitleKeys,
                blockedKeys: buildBlockedShowbizKeySet(next.blockedShowbizNames),
              },
            );
            const cleanP = cleanJunkShowbizPosts(next.posts || [], {
              protectedMainKeys,
              extraWorkTitleKeys,
            });
            const shouldFilterForeign = hasAction(
              'filter_foreign_artists',
              'region_mismatch',
              'all',
            );
            const filteredContacts = shouldFilterForeign
              ? cleanC.contacts.filter(
                  (c) =>
                    !isForeignCreatorForRegion(
                      `${c.name} ${c.handle || ''} ${c.role || ''}`,
                      region,
                    ),
                )
              : cleanC.contacts;
            const filteredPosts = shouldFilterForeign
              ? cleanP.posts.filter(
                  (p) =>
                    p.isMc ||
                    !isForeignCreatorForRegion(
                      `${p.authorName} ${p.authorHandle || ''} ${p.content.slice(0, 140)}`,
                      region,
                    ),
                )
              : cleanP.posts;
            removedContacts += Math.max(0, beforeC - filteredContacts.length);
            removedPosts += Math.max(0, beforeP - filteredPosts.length);
            next = {
              ...next,
              contacts: filteredContacts,
              posts: filteredPosts,
            };
          }

          // 2. Sửa dữ liệu bị lệch (tiền tệ, chỉ số âm/NaN, tài sản cá nhân, tracklist release)
          if (hasAction('all', 'currency_assets', 'fix_skewed_data')) {
            let econ = ensureShowbizEconomyState(state, next);
            econ = {
              ...econ,
              personalBalanceUsd: Number.isFinite(econ.personalBalanceUsd)
                ? Math.max(0, Math.round(econ.personalBalanceUsd))
                : 50_000,
              companyBalanceUsd: Number.isFinite(econ.companyBalanceUsd)
                ? Math.max(0, Math.round(econ.companyBalanceUsd))
                : 0,
            };
            if (state.player?.assets) {
              econ = syncCharacterAssetsIntoEconomy(econ, state.player.assets, {
                syncCash: false,
                replaceLists: false,
              });
            }
            const repairedReleases = (next.musicReleases || []).map((rel) => ({
              ...rel,
              viewsCount: Number.isFinite(rel.viewsCount)
                ? Math.max(0, Math.round(rel.viewsCount))
                : 0,
              likesCount: Number.isFinite(rel.likesCount)
                ? Math.max(0, Math.round(rel.likesCount))
                : 0,
              sharesCount: Number.isFinite(rel.sharesCount)
                ? Math.max(0, Math.round(rel.sharesCount))
                : 0,
              spotifyStreams:
                typeof rel.spotifyStreams === 'number' &&
                Number.isFinite(rel.spotifyStreams)
                  ? Math.max(0, Math.round(rel.spotifyStreams))
                  : rel.spotifyStreams,
              spotifyDailyStreams:
                typeof rel.spotifyDailyStreams === 'number' &&
                Number.isFinite(rel.spotifyDailyStreams)
                  ? Math.max(0, Math.round(rel.spotifyDailyStreams))
                  : rel.spotifyDailyStreams,
              royaltyEarnedUsd:
                typeof rel.royaltyEarnedUsd === 'number' &&
                Number.isFinite(rel.royaltyEarnedUsd)
                  ? Math.max(0, Math.round(rel.royaltyEarnedUsd))
                  : rel.royaltyEarnedUsd,
            }));
            const safeStats = next.creatorStats
              ? {
                  ...next.creatorStats,
                  instaFollowers: Number.isFinite(
                    next.creatorStats.instaFollowers,
                  )
                    ? Math.max(0, Math.round(next.creatorStats.instaFollowers))
                    : 0,
                  youtubeSubscribers: Number.isFinite(
                    next.creatorStats.youtubeSubscribers,
                  )
                    ? Math.max(
                        0,
                        Math.round(next.creatorStats.youtubeSubscribers),
                      )
                    : 0,
                  spotifyMonthlyListeners: Number.isFinite(
                    next.creatorStats.spotifyMonthlyListeners ?? 0,
                  )
                    ? Math.max(
                        0,
                        Math.round(
                          next.creatorStats.spotifyMonthlyListeners ?? 0,
                        ),
                      )
                    : 0,
                  activeRegion: region,
                  lastSyncedAt: now,
                }
              : next.creatorStats;
            next = {
              ...next,
              economy: econ,
              musicReleases: repairedReleases,
              creatorStats: safeStats,
            };
          }

          // 3. Đồng bộ hóa lại BXH 1–100 (YouTube + Billboard/Regional 1–100, chống ưu tiên Main, đúng khu vực)
          if (
            hasAction(
              'all',
              'region_mismatch',
              'chart_privilege_or_size',
              'resync_charts_100',
              'filter_foreign_artists',
              'fix_skewed_data',
            )
          ) {
            const ytSynced = syncYoutubeSubLeaderboard(state, next, {
              forceRebuildRegion: true,
            });
            const chartsRebuilt = refreshShowbizChartsAndMarket(
              state,
              {
                ...next,
                creatorStats: ytSynced.creatorStats,
                youtubeSubLeaderboard: ytSynced.leaderboard,
              },
              'charts',
            );
            next = {
              ...next,
              creatorStats: ytSynced.creatorStats,
              youtubeSubLeaderboard: ytSynced.leaderboard,
              lastYoutubeBoardUpdatedAt: ytSynced.updatedAt,
              economy: chartsRebuilt,
            };
          }

          // 4. Khởi tạo & bù đủ Spotify Global 100 + Regional 100 + Viral 50 + Genre 100
          if (
            hasAction(
              'all',
              'spotify_missing',
              'region_mismatch',
              'chart_privilege_or_size',
              'resync_charts_100',
              'filter_foreign_artists',
              'fix_skewed_data',
            )
          ) {
            next = {
              ...next,
              spotifyCharts: buildRegionSpotifyCharts(state, next),
              lastSpotifyUpdatedAt: now,
            };
          }

          // 5. Tái thiết lập tin tức thế giới & Trending theo đúng khu vực
          if (needsNewsRebuild) {
            next = {
              ...next,
              newsArticles: rebuiltNews,
              lastNewsUpdatedAt: now,
              trendingVideos: rebuiltTrending,
              lastTrendingUpdatedAt: now,
            };
          }

          const contactsAfter = (next.contacts || []).length;
          if (executedStructuredActions.length > 0 && actionIds.length === 0) {
            const parts: string[] = [];
            if (deletedContactNames.length > 0) {
              parts.push(`đã xóa & chặn ${deletedContactNames.length} liên hệ (${deletedContactNames.slice(0, 5).join(', ')})`);
            } else if (addedBlockedNames.length > 0) {
              parts.push(`đã đưa ${addedBlockedNames.length} tên vào danh sách chặn`);
            }
            if (cleanedNonArtistsCount > 0) {
              parts.push(`dọn ${cleanedNonArtistsCount} mục rác/không phải nghệ sĩ`);
            }
            if (syncedAddedArtistsCount > 0) {
              parts.push(`đồng bộ thêm ${syncedAddedArtistsCount} nghệ sĩ thật từ truyện`);
            }
            summaryLabel =
              parts.length > 0
                ? `Cập nhật danh bạ Showbiz: ${parts.join(', ')} (${contactsBefore} → ${contactsAfter} liên hệ).`
                : `Đã kiểm tra danh bạ Showbiz (${contactsAfter} liên hệ hợp lệ, không còn mục rác/đã chặn).`;
          } else if (actionIds.length === 1 && executedStructuredActions.length === 0) {
            const only = actionIds[0];
            if (only === 'resync_charts_100' || only === 'chart_privilege_or_size') {
              summaryLabel = `Đã đồng bộ hóa & bù đủ BXH 1–100 (${regionLabel}) không ưu tiên slot ảo.`;
            } else if (only === 'spotify_missing') {
              summaryLabel = `Đã khởi tạo đủ Spotify Global 100, Khu vực 100 & Viral 50 (${regionLabel}).`;
            } else if (only === 'filter_foreign_artists' || only === 'region_mismatch') {
              summaryLabel = `Đã lọc bỏ nghệ sĩ/kênh/tin ngoại lai khỏi khu vực ${regionLabel}.`;
            } else if (only === 'reset_world_news' || only === 'news_balance') {
              summaryLabel = `Đã tái thiết lập tin tức thế giới & Trending theo bối cảnh ${regionLabel}.`;
            } else if (only === 'fix_skewed_data' || only === 'currency_assets') {
              summaryLabel = `Đã sửa dữ liệu bị lệch (số dư, tài sản, chỉ số & danh bạ) trong save.`;
            } else if (only === 'all') {
              summaryLabel = `Đã tự động sửa & đồng bộ toàn bộ Showbiz Phone (${regionLabel}).`;
            }
          } else {
            summaryLabel = `Đã thực thi ${actionIds.length + executedStructuredActions.length} thao tác sửa Showbiz Phone (${regionLabel}).`;
          }

          const finalPhone: ShowbizPhoneState = {
            ...next,
            assistantChatHistory: prev.assistantChatHistory,
            lastMaintenanceRepairAt: now,
            lastMaintenanceSummary: summaryLabel,
          };

          return {
            finalPhone,
            contactsBefore,
            contactsAfter,
            deletedContactNames,
            addedBlockedNames,
            cleanedNonArtistsCount,
            syncedAddedArtistsCount,
            executedStructuredActions,
            removedContacts,
            removedPosts,
            summaryLabel,
          };
        };

        // Gọi trực tiếp onUpdatePhone và đọc lại chính object đã chuẩn hóa & lưu vào state gốc
        let committedMeta: ReturnType<typeof computePatchedPhone> | null = null;
        let committedPhone: ShowbizPhoneState | null = null;

        onUpdatePhone((prev) => {
          const computed = computePatchedPhone(prev);
          const normalized = normalizeShowbizPhoneState(computed.finalPhone);
          committedMeta = computed;
          committedPhone = normalized;
          return normalized;
        });

        // Dự phòng nếu môi trường gọi updater bất đồng bộ: chạy qua đúng normalizeShowbizPhoneState
        if (!committedMeta || !committedPhone) {
          const computed = computePatchedPhone(phone);
          committedMeta = computed;
          committedPhone = normalizeShowbizPhoneState(computed.finalPhone);
        }

        const verifiedPhone: ShowbizPhoneState = committedPhone;
        const verifiedMeta: ReturnType<typeof computePatchedPhone> = committedMeta;

        const postDiags = runShowbizDiagnostics(
          { ...state, showbizPhone: verifiedPhone },
          verifiedPhone,
        );
        const remainingIssues = postDiags.filter((d) => d.severity !== 'ok');
        const remainingIdSet = new Set(remainingIssues.map((d) => d.id));
        const resolvedWarnings = Array.from(beforeIssueMap.values()).filter(
          (item) => !remainingIdSet.has(item.id),
        );

        const youtubeCount = verifiedPhone.youtubeSubLeaderboard?.length || 0;
        const billboardCount = verifiedPhone.economy?.billboard?.length || 0;
        const regionalCount = verifiedPhone.economy?.melon?.length || 0;
        const spotifyGlobalCount =
          verifiedPhone.spotifyCharts?.global_100?.length || 0;
        const spotifyRegionalCount =
          verifiedPhone.spotifyCharts?.regional_100?.length || 0;
        const spotifyViralCount =
          verifiedPhone.spotifyCharts?.viral_50?.length || 0;

        if (!options?.silentBanner) {
          onShowBanner?.(
            `${verifiedMeta.summaryLabel} (Danh bạ ${verifiedPhone.contacts.length} · YT ${youtubeCount}/100 · BB ${billboardCount}/100 · Còn ${remainingIssues.length} cảnh báo.)`,
            remainingIssues.length === 0 ? 'info' : 'err',
          );
        }

        return {
          region,
          regionLabel,
          summaryLabel: verifiedMeta.summaryLabel,
          executedActions: actionIds,
          executedStructuredActions: verifiedMeta.executedStructuredActions,
          contactsBefore: verifiedMeta.contactsBefore,
          contactsAfter: verifiedPhone.contacts.length,
          deletedContactNames: verifiedMeta.deletedContactNames,
          addedBlockedNames: verifiedMeta.addedBlockedNames,
          cleanedNonArtistsCount: verifiedMeta.cleanedNonArtistsCount,
          syncedAddedArtistsCount: verifiedMeta.syncedAddedArtistsCount,
          removedContacts: verifiedMeta.removedContacts,
          removedPosts: verifiedMeta.removedPosts,
          youtubeCount,
          billboardCount,
          regionalCount,
          spotifyGlobalCount,
          spotifyRegionalCount,
          spotifyViralCount,
          newsCount: verifiedPhone.newsArticles?.length || 0,
          personalBalanceUsd: verifiedPhone.economy?.personalBalanceUsd ?? 0,
          resolvedWarnings,
          remainingIssues,
        };
      } finally {
        setBusyAction(null);
      }
    };

    const applyFixById = (
      id: FixActionId,
      targetRegionOverride?: ShowbizRegionId,
      options?: { silentBanner?: boolean },
    ) => applyFixActions([id], targetRegionOverride, options);

    const runLocalRuleFallback = async (
      text: string,
      fallbackReasonBadge?: string,
    ) => {
      const liveDiags = runShowbizDiagnostics(state, phone);
      const inferred = inferFixActionsFromUserText(
        text,
        liveDiags,
        phone.contacts || [],
      );

      if (inferred.isStatusOnly) {
        const liveIssues = liveDiags.filter((d) => d.severity !== 'ok');
        const regionMeta = getShowbizRegionMeta(activeRegion);
        const bal = phone.economy?.personalBalanceUsd ?? 0;
        const replyLines = [
          `• Đã nhận diện: Yêu cầu rà soát tình trạng Showbiz Phone hiện tại (${regionMeta.shortLabel}).`,
          liveIssues.length > 0
            ? `• Cảnh báo hiện có (${liveIssues.length}):\n${liveIssues.map((i) => `  - ${i.title}: ${i.detail}`).join('\n')}\n  Gợi ý: Nhắn "sửa hết các cảnh báo giúp mình" hoặc bấm "Sửa tất cả".`
            : '• Đã xử lý: Chưa cần can thiệp vì mọi bảng và chỉ số đều đang khớp chuẩn.',
          `• Trạng thái hiện tại: Khu vực ${regionMeta.shortLabel} · Danh bạ ${phone.contacts?.length || 0} (chặn ${phone.blockedShowbizNames?.length || 0}) · YouTube ${phone.youtubeSubLeaderboard?.length || 0}/100 · Billboard ${phone.economy?.billboard?.length || 0}/100 · KV ${phone.economy?.melon?.length || 0}/100 · Số dư ${formatUsdStandard(bal)}.`,
        ];
        appendPersistedChatMessages([
          {
            id: `a_${Date.now()}`,
            role: 'assistant',
            text: replyLines.join('\n'),
            badges: [
              ...(fallbackReasonBadge ? [fallbackReasonBadge] : []),
              regionMeta.shortLabel,
              liveIssues.length === 0
                ? 'Ổn định (0 cảnh báo)'
                : `${liveIssues.length} cảnh báo`,
            ],
            createdAt: Date.now(),
          },
        ]);
        return;
      }

      const actionsToRun: FixActionId[] =
        inferred.actions.length > 0
          ? inferred.actions
          : inferred.structuredActions.length > 0
            ? []
            : ['all'];
      const detectedLabels =
        inferred.labels.length > 0
          ? inferred.labels
          : ['Đồng bộ toàn diện dữ liệu Showbiz Phone đang bị lệch/thiếu'];

      const result = await applyFixActions(
        actionsToRun,
        inferred.explicitRegion || undefined,
        {
          silentBanner: true,
          busyKey: 'chat_rule',
          structuredActions: inferred.structuredActions,
        },
      );
      if (!result) return;

      const fixedDetails: string[] = [result.summaryLabel];
      if (result.deletedContactNames.length > 0) {
        fixedDetails.push(
          `Đã xóa & chặn tái hiện: ${result.deletedContactNames.slice(0, 8).join(', ')}.`,
        );
      }
      if (result.syncedAddedArtistsCount > 0) {
        fixedDetails.push(
          `Đã đồng bộ thêm ${result.syncedAddedArtistsCount} nghệ sĩ/nhân vật Showbiz thật.`,
        );
      }
      if (result.resolvedWarnings.length > 0) {
        fixedDetails.push(
          `Đã gỡ ${result.resolvedWarnings.length} cảnh báo: ${result.resolvedWarnings.map((w) => w.title).join(', ')}.`,
        );
      }
      if (result.removedPosts > 0) {
        fixedDetails.push(`Đã dọn ${result.removedPosts} bài đăng nhiễu/ngoại lai.`);
      }
      if (inferred.mentionsMelon && result.region !== 'kpop_korea') {
        fixedDetails.push(
          `Nguồn "Melon · Hàn Quốc" đã sẵn sàng đầy đủ Top 100 ca khúc Hàn Quốc/K-Pop.`,
        );
      }
      fixedDetails.push(
        'Đã lưu vĩnh viễn vào save và không ảnh hưởng mạch truyện.',
      );

      const statusLine = `Khu vực ${result.regionLabel} · Danh bạ ${result.contactsBefore} → ${result.contactsAfter} · YouTube ${result.youtubeCount}/100 · Billboard ${result.billboardCount}/100 · KV ${result.regionalCount}/100 · Spotify ${result.spotifyGlobalCount}/100 Global · Còn ${result.remainingIssues.length} cảnh báo.`;
      const remainingLine =
        result.remainingIssues.length > 0
          ? `• Cảnh báo vẫn còn (${result.remainingIssues.length}): ${result.remainingIssues.map((w) => `${w.title} — ${w.detail}`).join(' | ')}`
          : '';

      appendPersistedChatMessages([
        {
          id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          text: [
            `• Đã nhận diện: ${detectedLabels.join(' + ')}.`,
            `• Đã thực thi: ${fixedDetails.join(' ')}`,
            `• Trạng thái thực tế sau lưu: ${statusLine}`,
            remainingLine,
          ]
            .filter(Boolean)
            .join('\n'),
          badges: [
            ...(fallbackReasonBadge ? [fallbackReasonBadge] : []),
            `Danh bạ ${result.contactsAfter}`,
            result.remainingIssues.length === 0
              ? 'Đã sạch cảnh báo (0)'
              : `Còn ${result.remainingIssues.length} cảnh báo`,
          ],
          createdAt: Date.now(),
        },
      ]);
      onShowBanner?.(
        result.summaryLabel,
        result.remainingIssues.length === 0 ? 'info' : 'err',
      );
    };

    const handleSendFixChat = async (overrideText?: string) => {
      const text = (overrideText ?? chatInput).trim();
      if (!text || chatBusy || Boolean(busyAction)) return;

      const userMsg: ShowbizFixChatMessage = {
        id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text,
        createdAt: Date.now(),
      };
      const recentHistoryForAi = [...chatMessages.slice(-8), userMsg];
      appendPersistedChatMessages([userMsg]);
      if (!overrideText) setChatInput('');
      setChatBusy(true);

      try {
        // Nếu chưa cấu hình proxy/endpoint AI thì chạy thẳng bộ rule cục bộ mượt mà
        if (!secondaryRuntime.isReady) {
          await runLocalRuleFallback(text, 'Cục bộ');
          return;
        }

        const liveDiags = runShowbizDiagnostics(state, phone);
        const regionMeta = getShowbizRegionMeta(activeRegion);
        const contactsListing =
          (phone.contacts || []).length > 0
            ? (phone.contacts || [])
                .slice(0, 60)
                .map(
                  (c) =>
                    `- ${c.name} (${c.handle || '@unknown'}${c.role ? ` · ${c.role}` : ''})`,
                )
                .join('\n')
            : '(Danh bạ hiện đang trống)';
        const blockedListing =
          (phone.blockedShowbizNames || []).length > 0
            ? (phone.blockedShowbizNames || []).slice(0, 30).join(', ')
            : '(Chưa có)';
        const topBillboard = (phone.economy?.billboard || [])
          .slice(0, 5)
          .map((e) => `#${e.rank} ${e.title} — ${e.artist}`)
          .join(' | ');
        const topRegional = (phone.economy?.melon || [])
          .slice(0, 5)
          .map((e) => `#${e.rank} ${e.title} — ${e.artist}`)
          .join(' | ');
        const topNews = (phone.newsArticles || [])
          .slice(0, 6)
          .map((a) => `- ${a.headline}`)
          .join('\n');
        const recentStoryTurns = (state.turns || [])
          .slice(-5)
          .map((t, idx) => {
            const u = String(t.user || '').trim().slice(0, 180);
            const a = stripStoryPlanningAndMeta(t.assistant || '')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 360);
            return `[Lượt gần #${idx + 1}] Người chơi: ${u || '(tiếp diễn)'}\nDiễn biến: ${a}`;
          })
          .join('\n');

        const snapshotLines = [
          `Khu vực hiện tại: ${activeRegion} (${regionMeta.label})`,
          `Số lượng bảng thực tế:`,
          `- Danh bạ: ${phone.contacts?.length || 0} liên hệ · Danh sách chặn: ${phone.blockedShowbizNames?.length || 0} tên · Bài đăng MXH: ${phone.posts?.length || 0}`,
          `- YouTube Sub Top 100: ${phone.youtubeSubLeaderboard?.length || 0}/100`,
          `- Billboard Hot 100: ${phone.economy?.billboard?.length || 0}/100${topBillboard ? ` (Top 5: ${topBillboard})` : ''}`,
          `- BXH Khu vực (${regionMeta.regionalChartTitle}): ${phone.economy?.melon?.length || 0}/100${topRegional ? ` (Top 5: ${topRegional})` : ''}`,
          `- Spotify Global 100: ${phone.spotifyCharts?.global_100?.length || 0}/100 · Regional: ${phone.spotifyCharts?.regional_100?.length || 0}/100 · Viral: ${phone.spotifyCharts?.viral_50?.length || 0}/50`,
          `- Tin tức Showbiz: ${phone.newsArticles?.length || 0} bài · Trending: ${phone.trendingVideos?.length || 0} video`,
          `- Ngân hàng: Cá nhân ${formatUsdStandard(phone.economy?.personalBalanceUsd ?? 0)} · BĐS ${phone.economy?.realEstate?.length || 0} · Garage ${phone.economy?.garage?.length || 0} xe`,
          `- Chỉ số Main: IG ${formatCompactCountDot(fame.instaFollowers)} · YT ${formatCompactCountDot(fame.youtubeSubscribers)} · Spotify ${formatCompactCountDot(fame.spotifyMonthlyListeners)}/tháng`,
          '',
          `DANH BẠ SHOWBIZ HIỆN TẠI (${phone.contacts?.length || 0} mục):`,
          contactsListing,
          `DANH SÁCH ĐÃ CHẶN (blockedShowbizNames): ${blockedListing}`,
          ...(topNews ? ['', 'TIN TỨC SHOWBIZ GẦN ĐÂY:', topNews] : []),
          '',
          `CẢNH BÁO HỆ THỐNG HIỆN TẠI:`,
          ...liveDiags.map(
            (d) => `- [${d.id}] (${d.severity.toUpperCase()}) ${d.title}: ${d.detail}`,
          ),
          ...(recentStoryTurns
            ? ['', '=== 3-5 LƯỢT TRUYỆN GẦN NHẤT ===', recentStoryTurns]
            : []),
        ].join('\n');

        const historyStr = recentHistoryForAi
          .map((m) => `${m.role === 'user' ? 'Người chơi' : 'Trợ lý'}: ${m.text}`)
          .join('\n');

        const systemPrompt = [
          'Bạn là Trợ lý sửa lỗi kỹ thuật (out-of-band) CÓ QUYỀN THỰC THI HÀNH ĐỘNG TRỰC TIẾP trên Showbiz Phone của Ark Lite.',
          'Nhiệm vụ: đọc yêu cầu tự do của người chơi + toàn bộ danh bạ hiện tại + BXH + tin tức + 3–5 lượt truyện gần nhất, rồi trả về JSON chứa hành động thực thi thực sự để sửa state game.',
          'TUYỆT ĐỐI KHÔNG tự khẳng định "đã xóa/đã sửa xong" mà lại để rỗng cả "structuredActions" lẫn "actions". Nếu người chơi yêu cầu xóa/chặn/lọc tên rác/đồng bộ nghệ sĩ/sửa lỗi -> BẮT BUỘC chọn "mode": "repair" kèm hành động tương ứng!',
          'TUYỆT ĐỐI KHÔNG sửa mạch truyện chính (turns). Chỉ tác động lên Showbiz Phone state.',
          '',
          '1) Hành động có cấu trúc trong mảng "structuredActions" (ƯU TIÊN DÙNG cho thao tác danh bạ/blocklist):',
          '- { "type": "DELETE_CONTACTS", "names": ["Lexus LX", "Wav LAB"] }: Xóa đích danh các liên hệ khỏi danh bạ, DM, nhóm chat VÀ tự động ghi vào blockedShowbizNames để không bao giờ hiện lại.',
          '- { "type": "ADD_TO_BLOCKLIST", "names": ["Golden Pill Purple Lean"] }: Chặn vĩnh viễn tên/từ khóa khỏi danh bạ Showbiz.',
          '- { "type": "CLEAN_NON_ARTISTS" }: Quét và lọc sạch toàn bộ tên không phải con người/nghệ sĩ (xe hơi, thuốc/đồ uống, phòng thu/công ty, câu cảm thán, tên rác) khỏi danh bạ & đưa vào blocklist.',
          '- { "type": "SYNC_ACTIVE_ARTISTS" }: Đồng bộ lại nghệ sĩ/nhân vật Showbiz thật đang hoạt động trong truyện (tự tôn trọng blockedShowbizNames).',
          'MẸO QUAN TRỌNG: Hãy soi kỹ danh sách "DANH BẠ SHOWBIZ HIỆN TẠI" ở trên — nếu thấy các mục rõ ràng là xe hơi, thuốc/đồ uống, công ty/phòng thu, địa danh hay câu cảm thán mà người chơi nhờ xóa/lọc, hãy liệt kê chính xác tên đó vào DELETE_CONTACTS và/hoặc gọi CLEAN_NON_ARTISTS!',
          '',
          '2) Hành động hệ thống trong mảng "actions" (dùng cho BXH/Spotify/Tin tức/Tiền tệ/Khu vực):',
          '- "resync_charts_100": Bù đủ 100/100 cho YouTube, Billboard, BXH Khu vực (gồm Melon Hàn Quốc), Spotify.',
          '- "spotify_missing": Khởi tạo & bù đủ Spotify Global 100, Regional 100, Viral 50, Genre 100.',
          '- "filter_foreign_artists": Lọc bỏ nghệ sĩ/kênh/bài đăng/tin tức ngoại lai lệch khu vực.',
          '- "reset_world_news": Tái thiết lập tin tức thế giới & Trending cân bằng theo khu vực.',
          '- "fix_skewed_data": Sửa số dư âm/NaN, chuẩn hóa tiền tệ/chỉ số & đồng bộ tài sản.',
          '- "all": Sửa toàn diện tất cả cảnh báo hệ thống.',
          '',
          'Giá trị targetRegion hợp lệ (CHỈ điền khi người chơi muốn ĐỔI khu vực mặc định; nếu không hãy để null):',
          SHOWBIZ_REGION_OPTIONS.map((o) => `${o.id} (${o.shortLabel})`).join(', '),
          '',
          'Trả về DUY NHẤT 1 JSON object hợp lệ (không markdown):',
          '{',
          '  "mode": "repair" | "diagnose_only" | "out_of_scope",',
          '  "structuredActions": [{ "type": "DELETE_CONTACTS", "names": ["..."] }],',
          '  "actions": [],',
          '  "targetRegion": null,',
          '  "identified": "Tóm tắt ngắn lỗi/yêu cầu đã nhận diện",',
          '  "reply": "Câu trả lời ngắn gọn bằng tiếng Việt (tối đa 2 câu, giải thích rõ sẽ thực thi gì)",',
          '  "nextStep": "Gợi ý bước tiếp theo ngắn gọn nếu cần (hoặc chuỗi rỗng)"',
          '}',
        ].join('\n');

        const userPrompt = [
          '=== SNAPSHOT TRẠNG THÁI SHOWBIZ PHONE & TRUYỆN ===',
          snapshotLines,
          '',
          '=== HỘI THOẠI GẦN ĐÂY ===',
          historyStr,
          '',
          'Hãy phân tích yêu cầu mới nhất của Người chơi và trả về JSON hành động thực thi:',
        ].join('\n');

        const aiRes = await callAiJsonOrTextDetailed(
          secondaryRuntime.effectiveState,
          userPrompt,
          {
            systemPrompt,
            taskSlot: 'showbizPhone',
            modelOverride: secondaryRuntime.model,
            timeoutMs: 24000,
            maxTokens: 750,
            logPrefix: '[ShowbizFixChat]',
          },
        );

        if (!aiRes.ok || !aiRes.text) {
          await runLocalRuleFallback(text, 'Dự phòng cục bộ');
          return;
        }

        const cleanedText = stripModelThinking(aiRes.text);
        const parsed = parseShowbizJsonSafe<AiFixPlanPayload>(
          cleanedText,
          'ShowbizFixChat',
        );
        if (!parsed || typeof parsed !== 'object') {
          await runLocalRuleFallback(text, 'Dự phòng cục bộ');
          return;
        }

        const inferred = inferFixActionsFromUserText(
          text,
          liveDiags,
          phone.contacts || [],
        );
        let mode = String(parsed.mode || 'repair').toLowerCase();
        const safeActions = Array.isArray(parsed.actions)
          ? parsed.actions
              .map((a) => String(a || '').trim() as FixActionId)
              .filter((a): a is FixActionId => VALID_FIX_ACTION_SET.has(a))
          : [];
        const aiStructuredActions = parseStructuredActionsFromPayload(
          parsed.structuredActions,
        );
        const mergedStructuredActions: StructuredFixAction[] = [
          ...aiStructuredActions,
          ...inferred.structuredActions.filter(
            (infAct) =>
              !aiStructuredActions.some((aiAct) => aiAct.type === infAct.type),
          ),
        ];

        const rawTargetRegion =
          typeof parsed.targetRegion === 'string'
            ? (parsed.targetRegion.trim() as ShowbizRegionId)
            : null;
        const safeTargetRegion =
          rawTargetRegion && VALID_REGION_SET.has(rawTargetRegion)
            ? rawTargetRegion
            : inferred.explicitRegion || undefined;
        const modelShortTag = `AI · ${(aiRes.modelUsed || secondaryRuntime.model).split('/').pop() || 'Flash'}`;

        // Chống model chỉ trả text "đã sửa" mà không gọi hàm sửa state thật
        const replyClaimsMutated =
          typeof parsed.reply === 'string' &&
          /(đã sửa|đã xóa|đã xoá|đã chặn|đã đồng bộ|đã bù đủ|đã khởi tạo|đã vá|đã xử lý|đã cập nhật|đã lọc|đã dọn|hoàn tất)/i.test(
            parsed.reply,
          );
        if (
          mode !== 'out_of_scope' &&
          (inferred.wantsRepair ||
            replyClaimsMutated ||
            safeActions.length > 0 ||
            mergedStructuredActions.length > 0)
        ) {
          mode = 'repair';
        }

        // Trường hợp chỉ chẩn đoán hoặc vượt phạm vi sửa state an toàn
        if (mode === 'diagnose_only' || mode === 'out_of_scope') {
          const liveIssues = liveDiags.filter((d) => d.severity !== 'ok');
          const liveCountsLine = `Danh bạ ${phone.contacts?.length || 0} (chặn ${phone.blockedShowbizNames?.length || 0}) · YouTube ${phone.youtubeSubLeaderboard?.length || 0}/100 · Billboard ${phone.economy?.billboard?.length || 0}/100 · KV ${phone.economy?.melon?.length || 0}/100 · ${liveIssues.length} cảnh báo.`;
          const parts = [
            parsed.identified ? `• Đã nhận diện: ${parsed.identified}` : '',
            parsed.reply ? `• Phản hồi: ${parsed.reply}` : '',
            `• Số liệu thực tế hiện tại: ${liveCountsLine}`,
            parsed.nextStep ? `• Gợi ý tiếp theo: ${parsed.nextStep}` : '',
          ].filter(Boolean);
          appendPersistedChatMessages([
            {
              id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              role: 'assistant',
              text:
                parts.join('\n') ||
                'Mình đã rà soát trạng thái hiện tại. Bạn có thể yêu cầu xóa tên cụ thể, lọc danh bạ hoặc bấm "Sửa tất cả".',
              badges: [
                modelShortTag,
                mode === 'out_of_scope' ? 'Ngoài phạm vi state' : 'Chẩn đoán',
                `${liveIssues.length} cảnh báo`,
              ],
              createdAt: Date.now(),
            },
          ]);
          return;
        }

        // Chế độ thực thi sửa trạng thái thực sự
        const mergedActions = Array.from(
          new Set<FixActionId>([...safeActions, ...inferred.actions]),
        );
        const actionsToExecute: FixActionId[] =
          mergedActions.length > 0
            ? mergedActions
            : mergedStructuredActions.length > 0
              ? []
              : ['all'];

        const result = await applyFixActions(
          actionsToExecute,
          safeTargetRegion,
          {
            silentBanner: true,
            busyKey: 'chat_ai',
            structuredActions: mergedStructuredActions,
          },
        );
        if (!result) {
          await runLocalRuleFallback(text, 'Dự phòng cục bộ');
          return;
        }

        const mutationDetails: string[] = [];
        if (result.deletedContactNames.length > 0) {
          mutationDetails.push(
            `Đã xóa & chặn vĩnh viễn: ${result.deletedContactNames.slice(0, 10).join(', ')}`,
          );
        } else if (result.addedBlockedNames.length > 0) {
          mutationDetails.push(
            `Đã chặn tự thêm lại: ${result.addedBlockedNames.slice(0, 10).join(', ')}`,
          );
        }
        if (result.cleanedNonArtistsCount > 0) {
          mutationDetails.push(
            `Đã lọc ${result.cleanedNonArtistsCount} mục rác/không phải nghệ sĩ`,
          );
        }
        if (result.syncedAddedArtistsCount > 0) {
          mutationDetails.push(
            `Đã đồng bộ thêm ${result.syncedAddedArtistsCount} nghệ sĩ thật từ truyện`,
          );
        }
        if (result.resolvedWarnings.length > 0) {
          mutationDetails.push(
            `Đã gỡ ${result.resolvedWarnings.length} cảnh báo (${result.resolvedWarnings.map((w) => w.title).join(', ')})`,
          );
        }

        const executedLine =
          mutationDetails.length > 0
            ? mutationDetails.join(' · ') + '.'
            : result.summaryLabel;
        const statusLine = `Khu vực ${result.regionLabel} · Danh bạ ${result.contactsBefore} → ${result.contactsAfter} · YouTube ${result.youtubeCount}/100 · Billboard ${result.billboardCount}/100 · KV ${result.regionalCount}/100 · Spotify ${result.spotifyGlobalCount}/100 Global · Còn ${result.remainingIssues.length} cảnh báo.`;
        const remainingLine =
          result.remainingIssues.length > 0
            ? `• Cảnh báo vẫn còn (${result.remainingIssues.length}): ${result.remainingIssues.map((w) => `${w.title} — ${w.detail}`).join(' | ')}`
            : '';

        const finalLines = [
          parsed.identified ? `• Đã nhận diện: ${parsed.identified}` : '',
          parsed.reply ? `• Trợ lý: ${parsed.reply}` : '',
          `• Đã thực thi vào state game: ${executedLine}`,
          `• Trạng thái thực tế sau lưu: ${statusLine}`,
          remainingLine,
          parsed.nextStep ? `• Gợi ý: ${parsed.nextStep}` : '',
        ].filter(Boolean);

        appendPersistedChatMessages([
          {
            id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            role: 'assistant',
            text: finalLines.join('\n'),
            badges: [
              modelShortTag,
              `Danh bạ ${result.contactsAfter}`,
              result.remainingIssues.length === 0
                ? 'Đã sạch cảnh báo (0)'
                : `Còn ${result.remainingIssues.length} cảnh báo`,
            ],
            createdAt: Date.now(),
          },
        ]);
        onShowBanner?.(
          result.summaryLabel,
          result.remainingIssues.length === 0 ? 'info' : 'err',
        );
      } catch {
        // Fallback an toàn nếu model phụ lỗi mạng/quota/JSON để tuyệt đối không văng modal
        await runLocalRuleFallback(text, 'Dự phòng cục bộ');
      } finally {
        setChatBusy(false);
      }
    };

    const handleApplyCalibration = () => {
      const nextRegion = selectedRegion;
      const safeInsta = Math.max(0, Math.round(instaDraft || 0));
      const safeYt = Math.max(0, Math.round(ytDraft || 0));
      const safeSp = Math.max(0, Math.round(spDraft || 0));

      onUpdatePhone((prev) => {
        const patched: ShowbizPhoneState = {
          ...prev,
          activeRegion: nextRegion,
          manualStatsOverride: {
            instaFollowers: safeInsta,
            youtubeSubscribers: safeYt,
            spotifyMonthlyListeners: safeSp,
          },
          creatorStats: {
            ...(prev.creatorStats || {
              instaFollowers: safeInsta,
              youtubeSubscribers: safeYt,
              lastSyncedAt: Date.now(),
            }),
            instaFollowers: safeInsta,
            youtubeSubscribers: safeYt,
            spotifyMonthlyListeners: safeSp,
            activeRegion: nextRegion,
            lastSyncedAt: Date.now(),
          },
        };
        const ytSynced = syncYoutubeSubLeaderboard(state, patched, {
          forceRebuildRegion: true,
        });
        const withYt: ShowbizPhoneState = {
          ...patched,
          creatorStats: ytSynced.creatorStats,
          youtubeSubLeaderboard: ytSynced.leaderboard,
          lastYoutubeBoardUpdatedAt: ytSynced.updatedAt,
        };
        return {
          ...withYt,
          spotifyCharts: buildRegionSpotifyCharts(state, withYt),
          lastSpotifyUpdatedAt: Date.now(),
          economy: refreshShowbizChartsAndMarket(state, withYt, 'charts'),
        };
      });

      onShowBanner?.(
        `Đã hiệu chỉnh khu vực ${getShowbizRegionMeta(nextRegion).shortLabel} · IG ${formatCompactCountDot(safeInsta)} · YT ${formatCompactCountDot(safeYt)} · Spotify ${formatCompactCountDot(safeSp)} (ngoài mạch truyện).`,
        'info',
      );
    };

    return (
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-2 sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Trợ lý sửa lỗi trong game"
      >
        <div className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-white/[0.12] bg-[#0c1324] text-slate-100 shadow-2xl">
          {/* Modal Header */}
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] bg-[#101829] px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/35">
                <Wrench className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold text-white">
                  Trợ lý sửa lỗi · Showbiz Phone
                </h3>
                <p className="truncate text-[10.5px] text-slate-400">
                  Chat mô tả lỗi &amp; vá trạng thái ngoài mạch truyện
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-slate-300 hover:bg-white/[0.12] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Sub-Tabs */}
          <div className="grid grid-cols-2 gap-1 border-b border-white/[0.06] bg-[#090f1d] p-2">
            <button
              type="button"
              onClick={() => setTab('diagnostics')}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors ${
                tab === 'diagnostics'
                  ? 'bg-amber-500/22 text-amber-100 ring-1 ring-amber-400/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Quét &amp; Sửa lỗi ({issueCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('calibrate')}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors ${
                tab === 'calibrate'
                  ? 'bg-sky-500/22 text-sky-100 ring-1 ring-sky-400/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
              <span>Hiệu chỉnh nhanh</span>
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
            {tab === 'diagnostics' ? (
              <>
                {/* 4 Tùy chọn Làm sạch dữ liệu nhanh — lưu bền vững, không gián đoạn mạch truyện */}
                <div className="space-y-2 rounded-2xl border border-amber-400/20 bg-[#101829] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">
                        Làm sạch &amp; Sửa lỗi Showbiz nhanh
                      </div>
                      <div className="mt-0.5 text-[10.5px] text-slate-400">
                        Khu vực:{' '}
                        <strong className="text-sky-200">
                          {getShowbizRegionMeta(activeRegion).shortLabel}
                        </strong>{' '}
                        · Lưu vào save, không đụng mạch truyện
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(busyAction) || chatBusy}
                      onClick={() => void applyFixById('all')}
                      className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-xl bg-amber-500/25 px-2.5 text-[11px] font-bold text-amber-100 ring-1 ring-inset ring-amber-400/45 hover:bg-amber-500/35 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>
                        {busyAction === 'all' ? 'Đang sửa...' : 'Sửa tất cả'}
                      </span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        {
                          id: 'resync_charts_100' as const,
                          label: 'Đồng bộ hóa lại BXH 1-100',
                          desc: 'YouTube · Spotify · Billboard · Melon',
                          icon: BarChart3,
                          accent:
                            'bg-sky-500/14 text-sky-100 ring-sky-400/30 hover:bg-sky-500/24',
                        },
                        {
                          id: 'filter_foreign_artists' as const,
                          label: 'Lọc bỏ nghệ sĩ ngoại lai',
                          desc: 'Xóa kênh/tin lệch khu vực',
                          icon: FilterX,
                          accent:
                            'bg-rose-500/14 text-rose-100 ring-rose-400/30 hover:bg-rose-500/24',
                        },
                        {
                          id: 'reset_world_news' as const,
                          label: 'Tái thiết lập tin tức thế giới',
                          desc: 'Báo chí & Trending cân bằng',
                          icon: Newspaper,
                          accent:
                            'bg-emerald-500/14 text-emerald-100 ring-emerald-400/30 hover:bg-emerald-500/24',
                        },
                        {
                          id: 'fix_skewed_data' as const,
                          label: 'Sửa dữ liệu bị lệch',
                          desc: 'Tiền tệ · Tài sản · Chỉ số · Rác',
                          icon: DatabaseZap,
                          accent:
                            'bg-amber-500/14 text-amber-100 ring-amber-400/30 hover:bg-amber-500/24',
                        },
                      ] as const
                    ).map((act) => {
                      const Icon = act.icon;
                      const isRunning = busyAction === act.id;
                      return (
                        <button
                          key={act.id}
                          type="button"
                          disabled={Boolean(busyAction) || chatBusy}
                          onClick={() => void applyFixById(act.id)}
                          className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl px-2.5 py-2 text-left ring-1 ring-inset transition-colors disabled:opacity-50 ${act.accent}`}
                        >
                          <div className="flex w-full items-center gap-1.5">
                            {isRunning ? (
                              <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />
                            ) : (
                              <Icon className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span className="text-[11px] font-bold leading-tight">
                              {act.label}
                            </span>
                          </div>
                          <span className="mt-0.5 line-clamp-1 text-[9.5px] text-slate-300/85">
                            {act.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {phone.lastMaintenanceSummary && (
                    <div className="flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-[10.5px] text-emerald-200 ring-1 ring-emerald-400/20">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                      <span className="truncate">
                        {phone.lastMaintenanceSummary}
                      </span>
                    </div>
                  )}
                </div>

                {/* Khung chat tương tác trực tiếp mô tả lỗi (lưu vĩnh viễn + thực thi trực tiếp vào state) */}
                <div className="space-y-2 rounded-2xl border border-sky-400/25 bg-[#101829] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-sky-100">
                      <MessageSquareText className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                      <span className="truncate">Trợ lý AI sửa lỗi trực tiếp</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        title={
                          secondaryRuntime.isReady
                            ? `Dùng model phụ: ${secondaryRuntime.model}`
                            : 'Chưa cấu hình Proxy URL — dùng bộ tự sửa cục bộ'
                        }
                        className="max-w-[130px] truncate text-[10px] font-semibold text-sky-200/90"
                      >
                        {secondaryRuntime.isReady
                          ? secondaryRuntime.model.split('/').pop()
                          : 'Tự sửa cục bộ'}
                      </span>
                      {(phone.assistantChatHistory?.length || 0) > 0 && (
                        <button
                          type="button"
                          disabled={chatBusy || Boolean(busyAction)}
                          onClick={handleClearChatHistory}
                          title="Xóa lịch sử chat"
                          className="inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded-lg bg-white/[0.06] px-2 text-[10px] font-semibold text-slate-300 ring-1 ring-inset ring-white/[0.09] hover:bg-rose-500/20 hover:text-rose-200 disabled:opacity-45 whitespace-nowrap"
                        >
                          <Trash2 className="h-3 w-3 shrink-0" />
                          <span>Xóa lịch sử chat</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Lịch sử chat ngắn gọn */}
                  <div
                    ref={chatScrollRef}
                    className="max-h-[195px] space-y-2 overflow-y-auto rounded-xl border border-white/[0.06] bg-[#080d1a] p-2.5"
                  >
                    {chatMessages.map((msg) => {
                      const isUser = msg.role === 'user';
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${
                            isUser ? 'items-end' : 'items-start'
                          }`}
                        >
                          <div
                            className={`max-w-[92%] rounded-2xl px-2.5 py-2 text-[11px] leading-relaxed whitespace-pre-line ${
                              isUser
                                ? 'rounded-br-md bg-sky-500/25 text-sky-50 ring-1 ring-sky-400/35'
                                : 'rounded-bl-md bg-white/[0.06] text-slate-200 ring-1 ring-white/[0.08]'
                            }`}
                          >
                            {!isUser && (
                              <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-amber-300">
                                <Bot className="h-3 w-3 shrink-0" />
                                <span>Trợ lý sửa lỗi</span>
                              </div>
                            )}
                            <div>{msg.text}</div>
                            {msg.badges && msg.badges.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {msg.badges.map((b, idx) => (
                                  <span
                                    key={`${msg.id}_b_${idx}`}
                                    className="rounded-md bg-white/[0.07] px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-200"
                                  >
                                    {b}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {chatBusy && (
                      <div className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] px-2.5 py-1.5 text-[10.5px] text-amber-200">
                        <RefreshCw className="h-3 w-3 animate-spin" />
                        <span>Đang chẩn đoán &amp; áp dụng bản sửa...</span>
                      </div>
                    )}
                  </div>

                  {/* Gợi ý mô tả lỗi nhanh 1 chạm */}
                  <div className="no-scrollbar flex items-center gap-1 overflow-x-auto pb-0.5">
                    {FIX_CHAT_QUICK_PROMPTS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        disabled={chatBusy || Boolean(busyAction)}
                        onClick={() => void handleSendFixChat(chip)}
                        className="shrink-0 rounded-lg bg-white/[0.06] px-2 py-1 text-[10px] font-medium text-slate-300 ring-1 ring-inset ring-white/[0.09] transition-colors hover:bg-sky-500/20 hover:text-sky-100 disabled:opacity-50"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>

                  {/* Ô nhập & nút Gửi */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleSendFixChat();
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      disabled={chatBusy || Boolean(busyAction)}
                      placeholder="VD: Xóa Lexus LX, Wav LAB · lọc tên rác · đồng bộ nghệ sĩ..."
                      className="min-h-[38px] min-w-0 flex-1 rounded-xl bg-[#090f1d] px-3 text-[11.5px] text-slate-100 placeholder:text-slate-500 ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-sky-400/50 disabled:opacity-60"
                    />
                    <button
                      type="submit"
                      disabled={
                        !chatInput.trim() || chatBusy || Boolean(busyAction)
                      }
                      className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1 rounded-xl bg-sky-500 px-3 text-[11.5px] font-bold text-slate-950 transition-colors hover:bg-sky-400 disabled:opacity-45"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Gửi</span>
                    </button>
                  </form>
                </div>

                {/* Danh sách thẻ chẩn đoán hiện có */}
                <div className="space-y-2">
                  {diagnostics.map((item) => {
                    const isOk = item.severity === 'ok';
                    const isErr = item.severity === 'error';
                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl border p-3 ${
                          isOk
                            ? 'border-emerald-400/20 bg-emerald-500/[0.06]'
                            : isErr
                              ? 'border-rose-400/30 bg-rose-500/[0.08]'
                              : 'border-amber-400/25 bg-amber-500/[0.07]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-start gap-2">
                            {isOk ? (
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                            ) : (
                              <AlertTriangle
                                className={`mt-0.5 h-4 w-4 shrink-0 ${
                                  isErr ? 'text-rose-400' : 'text-amber-300'
                                }`}
                              />
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white">
                                {item.title}
                              </div>
                              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
                                {item.detail}
                              </p>
                            </div>
                          </div>
                          {item.canAutoFix && (
                            <button
                              type="button"
                              disabled={Boolean(busyAction) || chatBusy}
                              onClick={() => void applyFixById(item.id)}
                              className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg bg-white/[0.09] px-2.5 text-[11px] font-semibold text-white ring-1 ring-white/[0.14] hover:bg-white/[0.16] disabled:opacity-50 whitespace-nowrap"
                            >
                              <RefreshCw
                                className={`h-3 w-3 ${
                                  busyAction === item.id ? 'animate-spin' : ''
                                }`}
                              />
                              <span>Sửa</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="space-y-3">
                {/* Region Picker */}
                <div className="space-y-1.5 rounded-2xl border border-white/[0.08] bg-[#101829] p-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-sky-200">
                    <Globe2 className="h-3.5 w-3.5" />
                    <span>Đổi khu vực / thị trường địa lý</span>
                  </div>
                  <select
                    value={selectedRegion}
                    onChange={(e) =>
                      setSelectedRegion(e.target.value as ShowbizRegionId)
                    }
                    className="min-h-[40px] w-full rounded-xl bg-[#090f1d] px-3 text-xs font-semibold text-slate-100 ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-sky-400/50"
                  >
                    {SHOWBIZ_REGION_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[10.5px] text-slate-400">
                    Đổi khu vực sẽ tự xây dựng lại BXH YouTube 1–100, Spotify 1–100 và BXH khu vực cho khớp bối cảnh mới.
                  </p>
                </div>

                {/* Fame Preset Quick Fill */}
                <div className="space-y-2 rounded-2xl border border-white/[0.08] bg-[#101829] p-3">
                  <div className="text-xs font-bold text-slate-100">
                    Hiệu chỉnh Fame · Follow · Sub · Spotify Listeners
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {STARTING_FAME_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setInstaDraft(p.instaFollowers);
                          setYtDraft(p.youtubeSubscribers);
                          setSpDraft(p.spotifyMonthlyListeners);
                        }}
                        className="rounded-lg bg-white/[0.06] px-2 py-1 text-[10.5px] font-semibold text-slate-200 ring-1 ring-white/[0.1] hover:bg-sky-500/20 hover:text-sky-100"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-2 pt-1">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-300">
                        Instagram Followers
                      </span>
                      <CurrencyInput
                        value={instaDraft}
                        onChangeValue={setInstaDraft}
                        allowDecimal={false}
                        zeroAsEmpty={false}
                        className="min-h-[38px] w-full rounded-xl bg-[#090f1d] px-3 text-xs font-semibold text-slate-100 ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-sky-400/50"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-300">
                        YouTube Subscribers
                      </span>
                      <CurrencyInput
                        value={ytDraft}
                        onChangeValue={setYtDraft}
                        allowDecimal={false}
                        zeroAsEmpty={false}
                        className="min-h-[38px] w-full rounded-xl bg-[#090f1d] px-3 text-xs font-semibold text-slate-100 ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-sky-400/50"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-300">
                        Spotify Monthly Listeners
                      </span>
                      <CurrencyInput
                        value={spDraft}
                        onChangeValue={setSpDraft}
                        allowDecimal={false}
                        zeroAsEmpty={false}
                        className="min-h-[38px] w-full rounded-xl bg-[#090f1d] px-3 text-xs font-semibold text-slate-100 ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-sky-400/50"
                      />
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={handleApplyCalibration}
                    className="mt-1 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500/25 px-4 text-xs font-bold text-sky-50 ring-1 ring-inset ring-sky-400/45 hover:bg-sky-500/35"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Áp dụng hiệu chỉnh &amp; Đồng bộ BXH 1–100</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  });
ShowbizFixAssistantModal.displayName = 'ShowbizFixAssistantModal';
