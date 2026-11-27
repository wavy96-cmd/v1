import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Briefcase,
  Building2,
  Camera,
  Car,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Disc3,
  FileAudio,
  FileSignature,
  Home,
  Landmark,
  Lock,
  Mic,
  Plus,
  Radio,
  ReceiptText,
  ShoppingBag,
  Sliders,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ArkState,
  PersonalGarageVehicle,
  PersonalRealEstateItem,
  PersonalStudioEquipmentItem,
  PersonalStudioEquipmentSlotType,
  ShowbizBankAccountMode,
  ShowbizBusinessCategory,
  ShowbizBusinessVenture,
  ShowbizEconomyState,
  ShowbizPhoneState,
  ShowbizStudioWavFile,
} from '../types/ark';
import {
  SHOWBIZ_BUSINESS_TEMPLATES,
  SHOWBIZ_GARAGE_MARKET,
  SHOWBIZ_REAL_ESTATE_MARKET,
  SHOWBIZ_STUDIO_EQUIPMENT_MARKET,
  addPersonalEquipmentItem,
  buyShowbizGarageVehicle,
  buyShowbizRealEstate,
  buyShowbizStudioEquipment,
  computeInitialBrandSharePriceUsd,
  computeShowbizNetWorthSummary,
  computeShowbizStudioMetrics,
  computeWavQualityFromStages,
  createShowbizStudioWavFile,
  deleteShowbizStudioWavFile,
  exitShowbizBusinessVenture,
  formatStudioDurationLabel,
  formatUsd,
  formatVndApprox,
  foundMainShowbizCompany,
  getBusinessCategoryLabel,
  inferStudioGearMetadata,
  launchShowbizBusinessVenture,
  makeCompanyTicker,
  recordShowbizBankTransaction,
  removePersonalEquipmentItem,
  renameShowbizStudio,
  sellShowbizGarageVehicle,
  sellShowbizRealEstate,
  sellShowbizStudioEquipment,
  settleShowbizBusinessCycle,
  toggleStudioEquipmentEquipped,
  transferBetweenShowbizAccounts,
  updateShowbizAssetImage,
  updateShowbizStudioWavFile,
} from '../utils/showbizEconomy';
import {
  VEHICLE_TYPE_OPTIONS,
  getVehicleTypeLabel,
} from '../utils/characterPreset';
import { compressMusicCoverBundle } from '../utils/showbizMediaEngine';
import { getShowbizMcProfile } from '../utils/showbizPhone';
import { useHorizontalDragScroll } from '../utils/useHorizontalDragScroll';
import { CurrencyInput } from './CurrencyInput';

async function compressAssetThumbnail(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Tệp không phải ảnh hợp lệ.'));
      img.onload = () => {
        const maxSide = 420;
        const ratio = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || maxSide) * ratio));
        const h = Math.max(1, Math.round((img.height || maxSide) * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Không khởi tạo được bộ nén ảnh.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.62);
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

const AssetThumbSlot: React.FC<{
  kind: 'realestate' | 'garage' | 'equipment';
  title: string;
  imageData?: string;
  onPickImage: () => void;
  onRemoveImage: () => void;
  onZoom?: (url: string) => void;
}> = React.memo(({ kind, title, imageData, onPickImage, onRemoveImage, onZoom }) => {
  const FallbackIcon = kind === 'realestate' ? Home : kind === 'garage' ? Car : Disc3;
  const fallbackBg =
    kind === 'realestate'
      ? 'from-emerald-600/35 via-teal-700/25 to-slate-900 text-emerald-200 ring-emerald-400/25'
      : kind === 'garage'
        ? 'from-amber-600/35 via-orange-700/25 to-slate-900 text-amber-200 ring-amber-400/25'
        : 'from-sky-600/35 via-indigo-700/25 to-slate-900 text-sky-200 ring-sky-400/25';

  return (
    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/12 bg-[#0b1322]">
      {imageData ? (
        <>
          <button
            type="button"
            onClick={() => onZoom?.(imageData)}
            className="block h-full w-full"
            title={`Phóng to ảnh ${title}`}
          >
            <img
              src={imageData}
              alt={title}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover object-[50%_18%]"
            />
          </button>
          <button
            type="button"
            onClick={onRemoveImage}
            title="Xóa ảnh minh họa"
            className="absolute top-0.5 right-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-black/75 text-slate-200 hover:bg-rose-600 hover:text-white"
          >
            <X className="h-2.5 w-2.5" />
          </button>
          <button
            type="button"
            onClick={onPickImage}
            title="Đổi ảnh"
            className="absolute right-0.5 bottom-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-black/75 text-sky-200 hover:bg-sky-600 hover:text-white"
          >
            <Camera className="h-2.5 w-2.5" />
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={onPickImage}
          title={`Thêm ảnh minh họa nhẹ cho ${title}`}
          className={`flex h-full w-full flex-col items-center justify-center gap-0.5 bg-gradient-to-br ${fallbackBg} transition-opacity hover:opacity-90`}
        >
          <FallbackIcon className="h-4 w-4" />
          <span className="text-[8.5px] font-semibold opacity-85">+ Ảnh</span>
        </button>
      )}
    </div>
  );
});
AssetThumbSlot.displayName = 'AssetThumbSlot';

interface ShowbizBankBusinessAppProps {
  state: ArkState;
  phone: ShowbizPhoneState;
  economy: ShowbizEconomyState;
  onOpenContracts?: () => void;
  onOpenStocks?: () => void;
  onOpenDistributorWithWav?: (wavId: string) => void;
  onAdvanceStoryClock?: (minutes: number) => void;
  onOpenLightbox?: (url: string) => void;
  onUpdateEconomy: (
    updater: (prev: ShowbizEconomyState) => ShowbizEconomyState,
  ) => void;
  onBridgeToStory: (storyPrompt: string) => void;
  onShowBanner?: (text: string, type?: 'info' | 'err') => void;
}

const STUDIO_SLOT_LABELS: Record<PersonalStudioEquipmentSlotType, string> = {
  mic: 'Micro & Preamp',
  mixer: 'Bàn Mixer / Interface',
  acoustic: 'Cách âm & Loa kiểm âm',
  mastering: 'Hệ thống Mastering',
  instrument: 'Nhạc cụ & Synth',
  catalog: 'Master Catalog',
  other: 'Phụ kiện Studio',
};

type BankActionDrawer = 'none' | 'record' | 'transfer' | 'new_venture';
type BankInnerTab = 'ventures' | 'assets' | 'ledger';

export const ShowbizBankBusinessApp: React.FC<ShowbizBankBusinessAppProps> = React.memo(({
  state,
  phone,
  economy,
  onOpenContracts,
  onOpenStocks,
  onOpenDistributorWithWav,
  onAdvanceStoryClock,
  onOpenLightbox,
  onUpdateEconomy,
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
  const [accountMode, setAccountMode] =
    useState<ShowbizBankAccountMode>('personal');
  const [innerTab, setInnerTab] = useState<BankInnerTab>('ventures');
  const [drawer, setDrawer] = useState<BankActionDrawer>('none');
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'personal' | 'company'>('all');
  const [ledgerDirection, setLedgerDirection] = useState<'all' | 'in' | 'out'>('all');
  const [ledgerExpanded, setLedgerExpanded] = useState(false);

  // Company founding form (only shown when company is not yet founded)
  const companyFounded = Boolean(economy.companyFounded);
  const defaultCompanyMeta = useMemo(
    () => makeCompanyTicker(mc.name || mc.realName),
    [mc.name, mc.realName],
  );
  const [companyNameDraft, setCompanyNameDraft] = useState(
    economy.companyName || defaultCompanyMeta.companyName,
  );
  const [companyTickerDraft, setCompanyTickerDraft] = useState(
    economy.companyTicker || defaultCompanyMeta.ticker,
  );
  const [companySeedDraft, setCompanySeedDraft] = useState<number>(0);
  const estimatedIpoUsd = useMemo(
    () =>
      computeInitialBrandSharePriceUsd(
        state,
        phone,
        companyNameDraft || economy.companyName || defaultCompanyMeta.companyName,
      ),
    [state, phone, companyNameDraft, economy.companyName, defaultCompanyMeta.companyName],
  );

  // Record income/expense form
  const [txDir, setTxDir] = useState<'in' | 'out'>('in');
  const [txAmount, setTxAmount] = useState<number>(15000);
  const [txTitle, setTxTitle] = useState('');
  const [txNote, setTxNote] = useState('');

  // Internal transfer form
  const [transferAmount, setTransferAmount] = useState<number>(20000);

  // New business venture form (sample investment templates collapsed by default to keep vertical density sleek)
  const [templatesExpanded, setTemplatesExpanded] = useState(false);
  const [ventureCategory, setVentureCategory] =
    useState<ShowbizBusinessCategory>('music_project');
  const [ventureName, setVentureName] = useState('');
  const [ventureCapital, setVentureCapital] = useState<number>(30000);

  // Real Estate / Garage / Equipment quick drawers inside BĐS & Garage tab
  const [assetSubView, setAssetSubView] = useState<'realestate' | 'garage' | 'equipment'>('realestate');
  const [showReMarket, setShowReMarket] = useState(false);
  const [showCarMarket, setShowCarMarket] = useState(false);
  const [showStudioMarket, setShowStudioMarket] = useState(false);
  const [carMarketFilter, setCarMarketFilter] = useState<
    'all' | PersonalGarageVehicle['vehicleType']
  >('all');
  const carMarketFilterDrag = useHorizontalDragScroll();
  const [newEqName, setNewEqName] = useState('');
  const [newEqCat, setNewEqCat] =
    useState<PersonalStudioEquipmentItem['category']>('studio');
  const [newEqValue, setNewEqValue] = useState<number>(15000);
  const [newEqPurchaseReal, setNewEqPurchaseReal] = useState(true);

  // Interactive Studio Room & Recording (.wav) state
  const [studioRoomOpen, setStudioRoomOpen] = useState(true);
  const [editingStudioName, setEditingStudioName] = useState(false);
  const [studioNameDraft, setStudioNameDraft] = useState(
    economy.studioName || 'Phòng thu Studio riêng',
  );
  const [recordDrawerOpen, setRecordDrawerOpen] = useState(false);
  const [wavTitle, setWavTitle] = useState('');
  const [wavGenre, setWavGenre] = useState('Hip-Hop / R&B');
  const [wavLyrics, setWavLyrics] = useState('');
  const [wavDurationMinutes, setWavDurationMinutes] = useState<number>(180);
  const [wavDoArrange, setWavDoArrange] = useState(true);
  const [wavDoMix, setWavDoMix] = useState(true);
  const [wavDoMaster, setWavDoMaster] = useState(true);
  const [wavArrangementNote, setWavArrangementNote] = useState('');
  const [wavCoverAvatar, setWavCoverAvatar] = useState<string | undefined>(undefined);
  const [wavCoverThumb, setWavCoverThumb] = useState<string | undefined>(undefined);
  const [wavCoverDesc, setWavCoverDesc] = useState('');
  const [wavFeaturingArtist, setWavFeaturingArtist] = useState('');
  const [wavFeaturingRole, setWavFeaturingRole] = useState('');
  const [wavBridgeToStory, setWavBridgeToStory] = useState(true);
  const [expandedWavId, setExpandedWavId] = useState<string | null>(null);

  const wavCoverInputRef = useRef<HTMLInputElement | null>(null);
  const assetImageInputRef = useRef<HTMLInputElement | null>(null);
  const pendingImageTargetRef = useRef<{
    kind: 'realestate' | 'garage' | 'equipment';
    id: string;
  } | null>(null);

  const netWorth = useMemo(
    () => computeShowbizNetWorthSummary(economy),
    [economy],
  );
  const studioMetrics = useMemo(
    () => computeShowbizStudioMetrics(economy),
    [economy],
  );
  const studioWavFiles = economy.studioWavFiles || [];
  const previewWavQuality = useMemo(
    () =>
      computeWavQualityFromStages(
        studioMetrics.audioQualityScore,
        wavDoMix ? 'mixed' : 'raw',
        wavDoMaster ? 'mastered' : 'unmastered',
        wavDoArrange ? 'arranged' : 'draft',
      ),
    [studioMetrics.audioQualityScore, wavDoMix, wavDoMaster, wavDoArrange],
  );

  const activeContractsCount = useMemo(
    () =>
      (economy.contracts || []).filter((c) => c.status === 'active').length,
    [economy.contracts],
  );
  const pendingOffersCount = useMemo(
    () =>
      (economy.contracts || []).filter(
        (c) => c.status === 'offer' || c.status === 'negotiating',
      ).length,
    [economy.contracts],
  );

  const ownedRealEstate = economy.realEstate || [];
  const ownedGarage = economy.garage || [];
  const ownedEquipment = economy.equipmentCatalog || [];
  const totalAssetItemCount =
    ownedRealEstate.length + ownedGarage.length + ownedEquipment.length;

  const activeBalance =
    accountMode === 'company'
      ? economy.companyBalanceUsd
      : economy.personalBalanceUsd;

  const selectedTemplate = useMemo(
    () =>
      SHOWBIZ_BUSINESS_TEMPLATES.find((t) => t.category === ventureCategory) ||
      SHOWBIZ_BUSINESS_TEMPLATES[0],
    [ventureCategory],
  );

  const visibleTransactions = useMemo(() => {
    return economy.transactions.filter((t) => {
      if (ledgerFilter !== 'all' && t.account !== ledgerFilter) return false;
      if (ledgerDirection === 'in' && t.amountUsd < 0) return false;
      if (ledgerDirection === 'out' && t.amountUsd >= 0) return false;
      return true;
    });
  }, [economy.transactions, ledgerFilter, ledgerDirection]);

  const displayedTransactions = ledgerExpanded
    ? visibleTransactions.slice(0, 40)
    : visibleTransactions.slice(0, 8);

  const handleSelectTemplate = (tpl: (typeof SHOWBIZ_BUSINESS_TEMPLATES)[number]) => {
    setVentureCategory(tpl.category);
    setVentureName(tpl.name);
    setVentureCapital(tpl.minCapitalUsd);
    setTemplatesExpanded(false);
  };

  const handleRecordTx = () => {
    const res = recordShowbizBankTransaction(economy, {
      account: accountMode,
      direction: txDir,
      amountUsd: txAmount,
      title: txTitle,
      note: txNote,
      type: txDir === 'in' ? 'income' : 'expense',
    });
    if (!res.ok) {
      onShowBanner?.(res.error, 'err');
      return;
    }
    onUpdateEconomy(() => res.nextEconomy);
    setTxTitle('');
    setTxNote('');
    setDrawer('none');
    onShowBanner?.('Đã ghi nhận giao dịch vào sổ ngân hàng.', 'info');
  };

  const handleFoundCompany = (bridgeAfter = false) => {
    const res = foundMainShowbizCompany(state, phone, economy, {
      companyName: companyNameDraft || defaultCompanyMeta.companyName,
      ticker: companyTickerDraft || defaultCompanyMeta.ticker,
      seedCapitalFromPersonalUsd: companySeedDraft > 0 ? companySeedDraft : 0,
      source: 'manual',
    });
    if (!res.ok) {
      onShowBanner?.(res.error, 'err');
      return;
    }
    onUpdateEconomy(() => res.nextEconomy);
    setCompanySeedDraft(0);
    onShowBanner?.(
      `Đã thành lập ${res.nextEconomy.companyName} và mở giao dịch ${res.stock.symbol} ở mức khởi điểm ${formatUsd(res.stock.priceUsd)}.`,
      'info',
    );
    if (bridgeAfter) {
      onBridgeToStory(
        `[Cập nhật từ Điện thoại Showbiz — Thành lập Công ty]\n${mc.name} chính thức thành lập công ty riêng mang tên "${res.nextEconomy.companyName}" (mã cổ phiếu thương hiệu ${res.stock.symbol}, giá mở sàn khởi điểm ${formatUsd(res.stock.priceUsd)}). Hãy đưa sự kiện lập công ty này vào diễn biến truyện một cách tự nhiên.`,
      );
    }
  };

  const handleTransfer = () => {
    if (!companyFounded) {
      onShowBanner?.(
        'Bạn chưa thành lập công ty. Hãy mở công ty trước khi chuyển vốn quỹ doanh nghiệp.',
        'err',
      );
      setAccountMode('company');
      setDrawer('none');
      return;
    }
    const res = transferBetweenShowbizAccounts(
      economy,
      accountMode,
      transferAmount,
    );
    if (!res.ok) {
      onShowBanner?.(res.error, 'err');
      return;
    }
    onUpdateEconomy(() => res.nextEconomy);
    setDrawer('none');
    onShowBanner?.(
      accountMode === 'personal'
        ? `Đã chuyển ${formatUsd(transferAmount)} sang quỹ ${economy.companyName}.`
        : `Đã rút ${formatUsd(transferAmount)} về Tài khoản cá nhân.`,
      'info',
    );
  };

  const handleLaunchVenture = () => {
    const tpl = SHOWBIZ_BUSINESS_TEMPLATES.find(
      (t) => t.category === ventureCategory,
    );
    const res = launchShowbizBusinessVenture(economy, {
      name: ventureName || tpl?.name || 'Dự án Showbiz mới',
      category: ventureCategory,
      account: accountMode,
      capitalUsd: ventureCapital,
      monthlyYieldPct: tpl?.defaultYieldPct,
      riskLevel: tpl?.riskLevel,
    });
    if (!res.ok) {
      onShowBanner?.(res.error, 'err');
      return;
    }
    onUpdateEconomy(() => res.nextEconomy);
    setVentureName('');
    setTemplatesExpanded(false);
    setDrawer('none');
    setInnerTab('ventures');
    onShowBanner?.(
      `Đã khởi chạy dự án "${res.venture.name}" (${formatUsd(res.venture.investedUsd)}).`,
      'info',
    );
  };

  const handleSettleVenture = (venture: ShowbizBusinessVenture) => {
    const res = settleShowbizBusinessCycle(state, phone, economy, venture.id);
    if (!res.ok) {
      onShowBanner?.(res.error, 'err');
      return;
    }
    onUpdateEconomy(() => res.nextEconomy);
    onShowBanner?.(
      `Chốt kỳ "${venture.name}": ${formatUsd(res.netUsd, { signed: true })} — ${res.impactNote}.`,
      res.netUsd >= 0 ? 'info' : 'err',
    );
  };

  const handleExitVenture = (venture: ShowbizBusinessVenture) => {
    const res = exitShowbizBusinessVenture(economy, venture.id);
    if (!res.ok) {
      onShowBanner?.(res.error, 'err');
      return;
    }
    onUpdateEconomy(() => res.nextEconomy);
    onShowBanner?.(
      `Đã thoái vốn "${venture.name}", thu hồi ${formatUsd(res.payoutUsd)} về tài khoản.`,
      'info',
    );
  };

  const handleBridgeVenture = (venture: ShowbizBusinessVenture) => {
    onBridgeToStory(
      `[Cập nhật từ Điện thoại Showbiz — Ngân hàng & Kinh doanh]\nDự án "${venture.name}" (${getBusinessCategoryLabel(venture.category)}) hiện định giá ${formatUsd(venture.valuationUsd)}, đã chốt ${venture.cyclesSettled} kỳ với tổng lãi/lỗ ${formatUsd(venture.totalProfitUsd, { signed: true })}. ${venture.lastStoryImpact ? `Tình hình gần nhất: ${venture.lastStoryImpact}. ` : ''}Hãy đưa kết quả kinh doanh này vào mạch truyện hiện tại một cách tự nhiên.`,
    );
  };

  const handleBuyMarketRealEstate = (
    item: (typeof SHOWBIZ_REAL_ESTATE_MARKET)[number],
  ) => {
    const res = buyShowbizRealEstate(
      economy,
      {
        name: item.name,
        propertyType: item.propertyType,
        location: item.location,
        priceUsd: item.marketPriceUsd,
        monthlyIncomeUsd: item.monthlyIncomeUsd,
        note: item.note,
      },
      accountMode,
    );
    if (!res.ok || !res.nextEconomy) {
      onShowBanner?.(res.error || 'Không thể mua BĐS.', 'err');
      return;
    }
    onUpdateEconomy(() => res.nextEconomy!);
    setShowReMarket(false);
    onShowBanner?.(
      `Đã mua BĐS "${item.name}" (${formatUsd(item.marketPriceUsd)}).`,
      'info',
    );
  };

  const handleSellRealEstate = (prop: PersonalRealEstateItem) => {
    const res = sellShowbizRealEstate(economy, prop.id, accountMode);
    if (!res.ok || !res.nextEconomy) {
      onShowBanner?.(res.error || 'Không thể bán BĐS.', 'err');
      return;
    }
    onUpdateEconomy(() => res.nextEconomy!);
    onShowBanner?.(
      `Đã bán "${prop.name}", thu về ${formatUsd(res.proceedsUsd || 0)}.`,
      'info',
    );
  };

  const handleBuyMarketCar = (
    car: (typeof SHOWBIZ_GARAGE_MARKET)[number],
  ) => {
    const res = buyShowbizGarageVehicle(
      economy,
      {
        name: car.name,
        brand: car.brand,
        vehicleType: car.vehicleType,
        priceUsd: car.marketPriceUsd,
        color: car.color,
        note: car.note,
      },
      accountMode,
    );
    if (!res.ok || !res.nextEconomy) {
      onShowBanner?.(res.error || 'Không thể mua xe.', 'err');
      return;
    }
    onUpdateEconomy(() => res.nextEconomy!);
    setShowCarMarket(false);
    onShowBanner?.(
      `Đã đưa "${car.name}" vào Garage (${formatUsd(car.marketPriceUsd)}).`,
      'info',
    );
  };

  const handleSellCar = (car: PersonalGarageVehicle) => {
    const res = sellShowbizGarageVehicle(economy, car.id, accountMode);
    if (!res.ok || !res.nextEconomy) {
      onShowBanner?.(res.error || 'Không thể bán xe.', 'err');
      return;
    }
    onUpdateEconomy(() => res.nextEconomy!);
    onShowBanner?.(
      `Đã bán "${car.name}", thu về ${formatUsd(res.proceedsUsd || 0)} (giá thị trường).`,
      'info',
    );
  };

  const handleTriggerAssetPhoto = (
    kind: 'realestate' | 'garage' | 'equipment',
    id: string,
  ) => {
    pendingImageTargetRef.current = { kind, id };
    assetImageInputRef.current?.click();
  };

  const handleAssetPhotoFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const target = pendingImageTargetRef.current;
    pendingImageTargetRef.current = null;
    if (!file || !target) return;
    try {
      const compressed = await compressAssetThumbnail(file);
      onUpdateEconomy((prev) =>
        updateShowbizAssetImage(prev, target.kind, target.id, compressed),
      );
      onShowBanner?.('Đã lưu ảnh minh họa siêu nhẹ cho tài sản.', 'info');
    } catch {
      onShowBanner?.('Không thể xử lý ảnh này. Hãy chọn tệp JPG/PNG hợp lệ.', 'err');
    }
  };

  const handleRemoveAssetPhoto = (
    kind: 'realestate' | 'garage' | 'equipment',
    id: string,
  ) => {
    onUpdateEconomy((prev) => updateShowbizAssetImage(prev, kind, id, undefined));
  };

  const handleBuyMarketStudio = (
    item: (typeof SHOWBIZ_STUDIO_EQUIPMENT_MARKET)[number],
  ) => {
    const res = buyShowbizStudioEquipment(
      economy,
      {
        name: item.name,
        category: item.category,
        priceUsd: item.marketPriceUsd,
        note: item.note,
        slotType: item.slotType,
        audioQualityBonus: item.audioQualityBonus,
        mixBonus: item.mixBonus,
        masterBonus: item.masterBonus,
        arrangementBonus: item.arrangementBonus,
        equippedInStudio: false,
      },
      accountMode,
    );
    if (!res.ok || !res.nextEconomy) {
      onShowBanner?.(res.error || 'Không đủ số dư để mua thiết bị/studio.', 'err');
      return;
    }
    onUpdateEconomy(() => res.nextEconomy!);
    setStudioRoomOpen(true);
    onShowBanner?.(
      `Đã mua "${item.name}" — trừ đúng ${formatUsd(item.marketPriceUsd)} (còn ${formatUsd(res.remainingBalanceUsd ?? 0)}). Mở Phòng thu Studio để bấm lắp đặt!`,
      'info',
    );
  };

  const handleToggleEquipStudioGear = (eq: PersonalStudioEquipmentItem) => {
    const meta = inferStudioGearMetadata(eq);
    const willEquip = !meta.isEquipped;
    onUpdateEconomy((prev) => toggleStudioEquipmentEquipped(prev, eq.id, willEquip));
    onShowBanner?.(
      willEquip
        ? `Đã lắp "${eq.name}" vào Phòng thu (+${formatUsd(eq.estimatedValueUsd)}, +${meta.audioQualityBonus} điểm âm thanh).`
        : `Đã tháo "${eq.name}" khỏi Phòng thu về kho thiết bị.`,
      'info',
    );
  };

  const handleSaveStudioName = () => {
    onUpdateEconomy((prev) => renameShowbizStudio(prev, studioNameDraft));
    setEditingStudioName(false);
    onShowBanner?.('Đã cập nhật tên Phòng thu Studio.', 'info');
  };

  const handlePickWavCover = async (file: File) => {
    const res = await compressMusicCoverBundle(file);
    if (!res.ok || !res.coverAvatarData) {
      onShowBanner?.(res.error || 'Không thể nén ảnh bìa bản thu.', 'err');
      return;
    }
    setWavCoverAvatar(res.coverAvatarData);
    setWavCoverThumb(res.coverThumbData || res.coverAvatarData);
    onShowBanner?.(
      `Đã gắn ảnh bìa bản thu + thumbnail nhẹ (~${res.approxKb || 14} KB).`,
      'info',
    );
  };

  const handleCreateStudioWav = () => {
    if (!wavTitle.trim()) {
      onShowBanner?.('Hãy nhập tên bản thu âm trước khi xuất file .wav.', 'err');
      return;
    }
    const clock = state.memory?.storyClock;
    const storyTimeLabel = clock
      ? `${String(clock.hour).padStart(2, '0')}:${String(clock.minute).padStart(2, '0')} · ${clock.day}/${clock.month}/${clock.year}`
      : undefined;
    const res = createShowbizStudioWavFile(economy, {
      title: wavTitle,
      genre: wavGenre,
      lyrics: wavLyrics,
      durationMinutes: wavDurationMinutes,
      storyTimeLabel,
      mixStatus: wavDoMix ? 'mixed' : 'raw',
      masterStatus: wavDoMaster ? 'mastered' : 'unmastered',
      arrangementStatus: wavDoArrange ? 'arranged' : 'draft',
      arrangementNote: wavArrangementNote,
      coverAvatarData: wavCoverAvatar,
      coverThumbData: wavCoverThumb,
      coverDescription: wavCoverDesc,
      featuringArtist: wavFeaturingArtist,
      featuringRole: wavFeaturingRole,
      bridgedToStory: wavBridgeToStory,
    });
    if (!res.ok) {
      onShowBanner?.(res.error, 'err');
      return;
    }
    onUpdateEconomy(() => res.nextEconomy);
    if (onAdvanceStoryClock && wavDurationMinutes > 0) {
      onAdvanceStoryClock(wavDurationMinutes);
    }
    const wav = res.wavFile;
    if (wavBridgeToStory) {
      const stagesDone = [
        'Thu âm vocal/nhạc cụ',
        wav.arrangementStatus === 'arranged' ? 'Phối khí hoàn chỉnh' : 'Dựng beat nháp',
        wav.mixStatus === 'mixed' ? 'Mix cân bằng âm sắc' : 'Chưa mix',
        wav.masterStatus === 'mastered' ? 'Master xuất chuẩn phát hành' : 'Chưa master',
      ].join(' → ');
      const gearText =
        wav.equippedGearNames && wav.equippedGearNames.length > 0
          ? wav.equippedGearNames.slice(0, 5).join(', ')
          : 'dàn thu cơ bản tại phòng thu';
      const featText = wav.featuringArtist
        ? ` (ft. ${wav.featuringArtist}${wav.featuringRole ? ` · ${wav.featuringRole}` : ''})`
        : '';
      const coverText = wav.coverDescription?.trim()
        ? `Ảnh bìa thật (giữ đúng, không bịa khác): ${wav.coverDescription.trim()}\n`
        : '';
      onBridgeToStory(
        `[Lượt Truyện Phòng Thu Studio — Thu âm · Mix · Master · Xuất ${wav.fileName}]\n` +
          `${mc.name} dành ${wav.durationLabel} trong "${wav.studioNameSnapshot || studioMetrics.studioName}" (trị giá ${formatUsd(wav.studioValueAtRecordUsd || studioMetrics.studioValueUsd)}, thiết bị đang lắp: ${gearText}) để thực hiện ca khúc "${wav.title}"${featText} (${wav.genre}).\n` +
          `Quy trình hoàn thiện: ${stagesDone}.${wav.arrangementNote ? ` Ghi chú phối khí: ${wav.arrangementNote}.` : ''}\n` +
          coverText +
          `Kết quả: Xuất thành công file ${wav.fileName} đạt chất lượng âm thanh ${wav.audioQualityScore}/100.\n` +
          (wav.lyrics?.trim()
            ? `TOÀN BỘ LỜI BÀI HÁT (FULL LYRICS):\n${wav.lyrics.trim()}\n`
            : '') +
          `Hãy viết 1 lượt truyện sống động miêu tả trọn vẹn quá trình thu âm, điều chỉnh vocal trên micro, phối khí, mix & master và cảm xúc khi nghe trọn file ${wav.fileName} hoàn chỉnh (không yêu cầu dán lại lyric, không ép 4 bar nghe thử).`,
      );
    }
    setWavTitle('');
    setWavLyrics('');
    setWavArrangementNote('');
    setWavCoverAvatar(undefined);
    setWavCoverThumb(undefined);
    setWavCoverDesc('');
    setWavFeaturingArtist('');
    setWavFeaturingRole('');
    setRecordDrawerOpen(false);
    setExpandedWavId(wav.id);
    onShowBanner?.(
      `Đã xuất file ${wav.fileName} (${wav.audioQualityScore}/100 điểm âm thanh · ${wav.durationLabel}) vào Phòng thu Studio.`,
      'info',
    );
  };

  const handleToggleWavStage = (
    wav: ShowbizStudioWavFile,
    stage: 'mix' | 'master' | 'arrange',
  ) => {
    onUpdateEconomy((prev) =>
      updateShowbizStudioWavFile(prev, wav.id, {
        ...(stage === 'mix'
          ? { mixStatus: wav.mixStatus === 'mixed' ? 'raw' : 'mixed' }
          : {}),
        ...(stage === 'master'
          ? {
              masterStatus:
                wav.masterStatus === 'mastered' ? 'unmastered' : 'mastered',
            }
          : {}),
        ...(stage === 'arrange'
          ? {
              arrangementStatus:
                wav.arrangementStatus === 'arranged' ? 'draft' : 'arranged',
            }
          : {}),
      }),
    );
  };

  const handleSellEquipment = (eq: PersonalStudioEquipmentItem) => {
    const res = sellShowbizStudioEquipment(economy, eq.id, accountMode);
    if (!res.ok || !res.nextEconomy) {
      onShowBanner?.(res.error || 'Không thể thanh lý mục này.', 'err');
      return;
    }
    onUpdateEconomy(() => res.nextEconomy!);
    onShowBanner?.(
      `Đã thanh lý "${eq.name}", thu về ${formatUsd(res.proceedsUsd || 0)} vào ${accountMode === 'company' ? 'Quỹ công ty' : 'TK Cá nhân'}.`,
      'info',
    );
  };

  const handleAddEquipment = () => {
    if (!newEqName.trim()) {
      onShowBanner?.('Nhập tên thiết bị, phòng thu hoặc catalog bản quyền.', 'err');
      return;
    }
    if (newEqPurchaseReal && newEqValue > 0) {
      const res = buyShowbizStudioEquipment(
        economy,
        {
          name: newEqName,
          category: newEqCat,
          priceUsd: newEqValue,
          equippedInStudio: false,
        },
        accountMode,
      );
      if (!res.ok || !res.nextEconomy) {
        onShowBanner?.(res.error || 'Số dư không đủ để mua mới.', 'err');
        return;
      }
      onUpdateEconomy(() => res.nextEconomy!);
      setNewEqName('');
      setNewEqValue(15000);
      setStudioRoomOpen(true);
      onShowBanner?.(
        `Đã mua "${newEqName.trim()}" — trừ đúng ${formatUsd(newEqValue)} (còn ${formatUsd(res.remainingBalanceUsd ?? 0)}).`,
        'info',
      );
      return;
    }
    onUpdateEconomy((prev) =>
      addPersonalEquipmentItem(prev, {
        name: newEqName,
        category: newEqCat,
        estimatedValueUsd: newEqValue || 0,
      }),
    );
    setNewEqName('');
    setNewEqValue(15000);
    onShowBanner?.('Đã ghi nhận tài sản Studio / Thiết bị có sẵn vào kho.', 'info');
  };

  return (
    <div className="space-y-2.5">
      <input
        ref={assetImageInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleAssetPhotoFileChange(e)}
        className="hidden"
      />
      {/* Compact iOS Bank Card (Personal / Company Toggle + Net Worth Strip) */}
      <div
        className={`relative overflow-hidden rounded-2xl border p-3 shadow-md ${
          accountMode === 'company'
            ? 'border-amber-400/25 bg-gradient-to-br from-[#1f1b14] via-[#171923] to-[#0f172a]'
            : 'border-sky-400/25 bg-gradient-to-br from-[#0e1f3d] via-[#111c33] to-[#0b1220]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-black/35 p-0.5 ring-1 ring-inset ring-white/[0.08]">
            <button
              type="button"
              onClick={() => setAccountMode('personal')}
              className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
                accountMode === 'personal'
                  ? 'bg-sky-500/28 text-sky-50 ring-1 ring-inset ring-sky-400/45'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Wallet className="h-3 w-3 shrink-0" />
              <span>Cá nhân</span>
            </button>
            <button
              type="button"
              onClick={() => setAccountMode('company')}
              className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
                accountMode === 'company'
                  ? 'bg-amber-500/28 text-amber-50 ring-1 ring-inset ring-amber-400/45'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Building2 className="h-3 w-3 shrink-0" />
              <span>Công ty</span>
            </button>
          </div>

          <div className="flex items-center gap-1 text-[10.5px] font-medium text-slate-300 tabular-nums">
            <CreditCard className="h-3 w-3 text-slate-400" />
            <span>•••• {economy.bankCardLast4}</span>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <div className="min-w-0">
            <div className="truncate text-[10.5px] font-medium text-slate-400">
              {accountMode === 'company'
                ? companyFounded
                  ? `Doanh nghiệp · ${economy.companyName}${economy.companyTicker ? ` (${economy.companyTicker})` : ''}`
                  : 'Doanh nghiệp · Chưa thành lập công ty'
                : `Tài khoản chính · ${mc.name}`}
            </div>
            <div className="text-xl font-bold tracking-tight text-white tabular-nums sm:text-2xl">
              {formatUsd(activeBalance)}
            </div>
          </div>
          <div className="text-[11px] font-medium text-slate-300/85 tabular-nums">
            ≈ {formatVndApprox(activeBalance)}
          </div>
        </div>

        {/* Compact Net Worth Breakdown */}
        <div className="mt-2.5 grid grid-cols-2 gap-x-2.5 gap-y-1.5 border-t border-white/[0.08] pt-2 sm:grid-cols-4">
          <div className="min-w-0">
            <div className="truncate text-[10px] text-slate-400">Tài sản ròng</div>
            <div className="truncate text-[11.5px] font-bold text-emerald-300 tabular-nums">
              {formatUsd(netWorth.totalNetWorthUsd, { compact: true })}
            </div>
          </div>
          <div className="min-w-0">
            <div className="truncate text-[10px] text-slate-400">BĐS · Garage</div>
            <div className="truncate text-[11.5px] font-bold text-violet-200 tabular-nums">
              {formatUsd(netWorth.personalAssetsValueUsd, { compact: true })}
            </div>
          </div>
          <div className="min-w-0">
            <div className="truncate text-[10px] text-slate-400">Cổ phiếu · Coin</div>
            <div className="truncate text-[11.5px] font-bold text-sky-200 tabular-nums">
              {formatUsd(netWorth.portfolioValueUsd, { compact: true })}
            </div>
          </div>
          <div className="min-w-0">
            <div className="truncate text-[10px] text-slate-400">Dự án KD</div>
            <div className="truncate text-[11.5px] font-bold text-amber-200 tabular-nums">
              {formatUsd(netWorth.businessEquityUsd, { compact: true })}
            </div>
          </div>
        </div>

        {(onOpenContracts || (companyFounded && onOpenStocks)) && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-2 text-[11px]">
            {onOpenContracts && (
              <button
                type="button"
                onClick={onOpenContracts}
                className="inline-flex items-center gap-1.5 font-semibold text-sky-300 transition-colors hover:text-sky-200"
              >
                <FileSignature className="h-3.5 w-3.5 shrink-0" />
                <span className="tabular-nums">
                  Hợp đồng: {activeContractsCount} hiệu lực
                  {pendingOffersCount > 0 ? ` · ${pendingOffersCount} lời mời mới` : ''}
                </span>
              </button>
            )}
            {companyFounded && onOpenStocks && (
              <button
                type="button"
                onClick={onOpenStocks}
                className="inline-flex items-center gap-1 font-semibold text-amber-300 transition-colors hover:text-amber-200"
              >
                <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                <span>Cổ phiếu {economy.companyTicker || 'thương hiệu'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Company Founding Panel when switching to Company mode before founding */}
      {accountMode === 'company' && !companyFounded && (
        <div className="space-y-2.5 rounded-2xl border border-amber-400/25 bg-[#11192a]/95 p-3">
          <div className="flex items-start gap-2">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-amber-200">
                Chưa thành lập công ty riêng
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
                Khi bạn thành lập công ty trong truyện (hoặc đăng ký ngay tại đây), tài khoản doanh nghiệp sẽ kích hoạt và mở niêm yết cổ phiếu thương hiệu ở mức khởi điểm thực tế{' '}
                <span className="font-bold text-emerald-300 tabular-nums">
                  {formatUsd(estimatedIpoUsd)}
                </span>
                .
              </p>
            </div>
          </div>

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
              placeholder={`Mã CK (VD: ${defaultCompanyMeta.ticker})`}
              className="min-h-[38px] w-full rounded-xl bg-[#090f1d] px-3 text-xs font-bold uppercase tracking-wide text-amber-100 placeholder:text-slate-500 ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-amber-400/50"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-[160px] flex-1">
              <CurrencyInput
                value={companySeedDraft}
                onChangeValue={setCompanySeedDraft}
                placeholder="Góp vốn ban đầu từ Cá nhân (tùy chọn, USD)"
                className="min-h-[38px] w-full rounded-xl bg-[#090f1d] px-3 text-xs font-semibold text-slate-100 tabular-nums placeholder:text-slate-500 ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-amber-400/50"
              />
            </div>
            <button
              type="button"
              onClick={() => handleFoundCompany(false)}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-amber-500/24 px-3.5 text-xs font-bold text-amber-50 ring-1 ring-inset ring-amber-400/45 transition-colors hover:bg-amber-500/34 whitespace-nowrap"
            >
              <Building2 className="h-3.5 w-3.5 shrink-0" />
              <span>Thành lập công ty</span>
            </button>
            <button
              type="button"
              onClick={() => handleFoundCompany(true)}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500/20 px-3 text-xs font-semibold text-emerald-100 ring-1 ring-inset ring-emerald-400/35 transition-colors hover:bg-emerald-500/30 whitespace-nowrap"
            >
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
              <span>Lập &amp; đưa vào truyện</span>
            </button>
          </div>
        </div>
      )}

      {/* Compact Quick Banking Actions */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => {
            setTemplatesExpanded(false);
            setDrawer((d) => (d === 'new_venture' ? 'none' : 'new_venture'));
          }}
          className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold ring-1 ring-inset transition-colors ${
            drawer === 'new_venture'
              ? 'bg-emerald-500/24 text-emerald-100 ring-emerald-400/45'
              : 'bg-[#11192a] text-slate-200 ring-white/[0.08] hover:bg-[#17233a]'
          }`}
        >
          <Plus className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
          <span className="truncate">Mở dự án</span>
        </button>

        <button
          type="button"
          onClick={() => setDrawer((d) => (d === 'record' ? 'none' : 'record'))}
          className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold ring-1 ring-inset transition-colors ${
            drawer === 'record'
              ? 'bg-sky-500/24 text-sky-100 ring-sky-400/45'
              : 'bg-[#11192a] text-slate-200 ring-white/[0.08] hover:bg-[#17233a]'
          }`}
        >
          <Landmark className="h-3.5 w-3.5 shrink-0 text-sky-300" />
          <span className="truncate">Thu / Chi</span>
        </button>

        <button
          type="button"
          onClick={() =>
            setDrawer((d) => (d === 'transfer' ? 'none' : 'transfer'))
          }
          className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold ring-1 ring-inset transition-colors ${
            drawer === 'transfer'
              ? 'bg-amber-500/24 text-amber-100 ring-amber-400/45'
              : 'bg-[#11192a] text-slate-200 ring-white/[0.08] hover:bg-[#17233a]'
          }`}
        >
          <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span className="truncate">Chuyển quỹ</span>
        </button>
      </div>

      {/* Collapsible Drawer: Launch New Showbiz/Modern Business Venture (Templates collapsed by default!) */}
      {drawer === 'new_venture' && (
        <div className="space-y-2.5 rounded-2xl border border-emerald-400/25 bg-[#0f1829] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-xs font-bold text-slate-100">
                Mở dự án mới (quỹ {accountMode === 'company' ? 'Công ty' : 'Cá nhân'})
              </span>
              <div className="text-[10.5px] text-slate-400 tabular-nums">
                Loại: <span className="text-emerald-300">{selectedTemplate.categoryLabel}</span> · ~{selectedTemplate.defaultYieldPct}%/kỳ
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTemplatesExpanded((v) => !v)}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-white/[0.06] px-2.5 text-[11px] font-semibold text-emerald-200 ring-1 ring-inset ring-emerald-400/25 hover:bg-white/[0.1]"
              >
                <span>Gói mẫu ({SHOWBIZ_BUSINESS_TEMPLATES.length})</span>
                {templatesExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setDrawer('none')}
                className="px-1.5 text-[11px] font-medium text-slate-400 hover:text-slate-200"
              >
                Đóng
              </button>
            </div>
          </div>

          {/* Compact category selector strip when full template cards are collapsed */}
          {!templatesExpanded ? (
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {SHOWBIZ_BUSINESS_TEMPLATES.map((tpl) => {
                const active = ventureCategory === tpl.category;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleSelectTemplate(tpl)}
                    className={`min-h-[32px] shrink-0 rounded-lg px-2.5 text-[11px] font-semibold ring-1 ring-inset transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-emerald-500/20 text-emerald-100 ring-emerald-400/45'
                        : 'bg-[#0a101e] text-slate-300 ring-white/[0.08] hover:bg-white/[0.05]'
                    }`}
                  >
                    {tpl.categoryLabel}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {SHOWBIZ_BUSINESS_TEMPLATES.map((tpl) => {
                const selected = ventureCategory === tpl.category;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleSelectTemplate(tpl)}
                    className={`rounded-xl p-2 text-left ring-1 ring-inset transition-colors ${
                      selected
                        ? 'bg-emerald-500/18 ring-emerald-400/45'
                        : 'bg-[#0a101e] ring-white/[0.07] hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11.5px] font-bold text-slate-100">
                        {tpl.name}
                      </span>
                      <span className="shrink-0 text-[10px] font-semibold text-emerald-300 tabular-nums">
                        ~{tpl.defaultYieldPct}%
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[10px] text-slate-400 tabular-nums">
                      Vốn {formatUsd(tpl.minCapitalUsd)} · {tpl.summary}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={ventureName}
              onChange={(e) => setVentureName(e.target.value)}
              placeholder={`Tên dự án (VD: ${selectedTemplate.name})`}
              className="min-h-[38px] w-full rounded-xl bg-[#0a101e] px-3 text-xs text-slate-100 placeholder:text-slate-500 ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-emerald-400/50"
            />
            <div className="flex items-center gap-1.5">
              <CurrencyInput
                value={ventureCapital}
                onChangeValue={setVentureCapital}
                placeholder="Vốn (VD: 30.000)"
                className="min-h-[38px] min-w-0 flex-1 rounded-xl bg-[#0a101e] px-3 text-xs font-semibold text-slate-100 tabular-nums ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-emerald-400/50"
              />
              <button
                type="button"
                onClick={handleLaunchVenture}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500/28 px-3.5 text-xs font-bold text-emerald-50 ring-1 ring-inset ring-emerald-400/45 hover:bg-emerald-500/38 whitespace-nowrap"
              >
                <Briefcase className="h-3.5 w-3.5 shrink-0" />
                <span>Giải ngân</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Drawer: Manual Income / Expense */}
      {drawer === 'record' && (
        <div className="space-y-2 rounded-2xl border border-sky-400/25 bg-[#0f1829] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-100">
              Ghi nhận dòng tiền ({accountMode === 'company' ? 'Công ty' : 'Cá nhân'})
            </span>
            <div className="inline-flex rounded-lg bg-[#080d18] p-0.5 ring-1 ring-inset ring-white/[0.08]">
              <button
                type="button"
                onClick={() => setTxDir('in')}
                className={`min-h-[28px] rounded-md px-2 text-[11px] font-semibold ${
                  txDir === 'in'
                    ? 'bg-emerald-500/24 text-emerald-100'
                    : 'text-slate-400'
                }`}
              >
                Tiền vào (+)
              </button>
              <button
                type="button"
                onClick={() => setTxDir('out')}
                className={`min-h-[28px] rounded-md px-2 text-[11px] font-semibold ${
                  txDir === 'out'
                    ? 'bg-rose-500/24 text-rose-100'
                    : 'text-slate-400'
                }`}
              >
                Chi ra (-)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={txTitle}
              onChange={(e) => setTxTitle(e.target.value)}
              placeholder="Nội dung (VD: Ký đại sứ thương hiệu...)"
              className="min-h-[38px] w-full rounded-xl bg-[#0a101e] px-3 text-xs text-slate-100 placeholder:text-slate-500 ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-sky-400/50"
            />
            <CurrencyInput
              value={txAmount}
              onChangeValue={setTxAmount}
              placeholder="Số tiền USD (VD: 15.000)"
              className="min-h-[38px] w-full rounded-xl bg-[#0a101e] px-3 text-xs font-semibold text-slate-100 tabular-nums ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-sky-400/50"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={txNote}
              onChange={(e) => setTxNote(e.target.value)}
              placeholder="Ghi chú thêm (tùy chọn)"
              className="min-h-[38px] min-w-0 flex-1 rounded-xl bg-[#0a101e] px-3 text-xs text-slate-100 placeholder:text-slate-500 ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-sky-400/50"
            />
            <button
              type="button"
              onClick={handleRecordTx}
              className="inline-flex min-h-[38px] shrink-0 items-center rounded-xl bg-sky-500/26 px-3.5 text-xs font-bold text-sky-50 ring-1 ring-inset ring-sky-400/45 hover:bg-sky-500/36"
            >
              Xác nhận
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Drawer: Internal Transfer Personal <-> Company */}
      {drawer === 'transfer' && (
        <div className="space-y-2 rounded-2xl border border-amber-400/25 bg-[#0f1829] p-3">
          {!companyFounded ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>
                Chưa có quỹ công ty để chuyển tiền. Hãy thành lập công ty trước.
              </span>
              <button
                type="button"
                onClick={() => {
                  setAccountMode('company');
                  setDrawer('none');
                }}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl bg-amber-500/22 px-3 text-[11.5px] font-semibold text-amber-100 ring-1 ring-inset ring-amber-400/40"
              >
                <Building2 className="h-3.5 w-3.5 shrink-0" />
                <span>Mở công ty</span>
              </button>
            </div>
          ) : (
            <>
              <div className="text-xs font-bold text-slate-100">
                {accountMode === 'personal'
                  ? `Chuyển vốn từ Cá nhân → ${economy.companyName}`
                  : `Rút tiền từ ${economy.companyName} → Tài khoản Cá nhân`}
              </div>
              <div className="flex items-center gap-1.5">
                <CurrencyInput
                  value={transferAmount}
                  onChangeValue={setTransferAmount}
                  placeholder="Số tiền USD (VD: 20.000)"
                  className="min-h-[38px] min-w-0 flex-1 rounded-xl bg-[#0a101e] px-3 text-xs font-semibold text-slate-100 tabular-nums ring-1 ring-inset ring-white/[0.1] focus:outline-none focus:ring-amber-400/50"
                />
                <button
                  type="button"
                  onClick={handleTransfer}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-amber-500/26 px-3.5 text-xs font-bold text-amber-50 ring-1 ring-inset ring-amber-400/45 hover:bg-amber-500/36"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
                  <span>Chuyển ngay</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Inner Switch: Dự án / BĐS & Garage / Sao kê */}
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#090f1d] p-1 ring-1 ring-inset ring-white/[0.07]">
        <button
          type="button"
          onClick={() => setInnerTab('ventures')}
          className={`flex min-h-[38px] items-center justify-center gap-1 rounded-lg px-1.5 text-[11.5px] font-semibold transition-colors ${
            innerTab === 'ventures'
              ? 'bg-sky-500/22 text-sky-100 ring-1 ring-inset ring-sky-400/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Briefcase className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Dự án ({economy.ventures.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setInnerTab('assets')}
          className={`flex min-h-[38px] items-center justify-center gap-1 rounded-lg px-1.5 text-[11.5px] font-semibold transition-colors ${
            innerTab === 'assets'
              ? 'bg-violet-500/24 text-violet-100 ring-1 ring-inset ring-violet-400/45'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Home className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">BĐS·Xe ({totalAssetItemCount})</span>
        </button>
        <button
          type="button"
          onClick={() => setInnerTab('ledger')}
          className={`flex min-h-[38px] items-center justify-center gap-1 rounded-lg px-1.5 text-[11.5px] font-semibold transition-colors ${
            innerTab === 'ledger'
              ? 'bg-sky-500/22 text-sky-100 ring-1 ring-inset ring-sky-400/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <ReceiptText className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Sao kê ({economy.transactions.length})</span>
        </button>
      </div>

      {/* PERSONAL ASSETS: BĐS, GARAGE & STUDIO/CATALOG */}
      {innerTab === 'assets' && (
        <div className="space-y-2.5">
          {/* Sub-tabs */}
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#0d1424] p-1 ring-1 ring-inset ring-white/[0.06]">
            <button
              type="button"
              onClick={() => setAssetSubView('realestate')}
              className={`flex min-h-[34px] items-center justify-center gap-1 rounded-lg text-[11px] font-semibold ${
                assetSubView === 'realestate'
                  ? 'bg-emerald-500/22 text-emerald-100 ring-1 ring-inset ring-emerald-400/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Home className="h-3 w-3 shrink-0" />
              <span>BĐS ({ownedRealEstate.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setAssetSubView('garage')}
              className={`flex min-h-[34px] items-center justify-center gap-1 rounded-lg text-[11px] font-semibold ${
                assetSubView === 'garage'
                  ? 'bg-amber-500/22 text-amber-100 ring-1 ring-inset ring-amber-400/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Car className="h-3 w-3 shrink-0" />
              <span>Garage ({ownedGarage.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setAssetSubView('equipment')}
              className={`flex min-h-[34px] items-center justify-center gap-1 rounded-lg text-[11px] font-semibold ${
                assetSubView === 'equipment'
                  ? 'bg-sky-500/22 text-sky-100 ring-1 ring-inset ring-sky-400/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Disc3 className="h-3 w-3 shrink-0" />
              <span>Studio ({ownedEquipment.length})</span>
            </button>
          </div>

          {/* REAL ESTATE SECTION */}
          {assetSubView === 'realestate' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="text-[11px] text-slate-300">
                  Tổng giá trị BĐS:{' '}
                  <span className="font-bold text-emerald-300 tabular-nums">
                    {formatUsd(netWorth.realEstateValueUsd)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowReMarket((v) => !v)}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 text-[11px] font-semibold text-emerald-100 ring-1 ring-inset ring-emerald-400/40 hover:bg-emerald-500/30"
                >
                  <Plus className="h-3 w-3 shrink-0" />
                  <span>{showReMarket ? 'Đóng sàn BĐS' : 'Sàn BĐS thực tế'}</span>
                </button>
              </div>

              {showReMarket && (
                <div className="space-y-1.5 rounded-2xl border border-emerald-400/25 bg-[#0e1a27]/95 p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-semibold text-emerald-200">
                    <span>
                      Sàn BĐS thực tế ({accountMode === 'company' ? 'Quỹ công ty' : 'TK Cá nhân'})
                    </span>
                    <span className="tabular-nums text-emerald-300">
                      Số dư: {formatUsd(activeBalance)}
                    </span>
                  </div>
                  {SHOWBIZ_REAL_ESTATE_MARKET.map((mkt) => (
                    <div
                      key={mkt.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-black/25 p-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11.5px] font-bold text-slate-100">
                          {mkt.name}
                        </div>
                        <div className="truncate text-[10px] text-slate-400">
                          {mkt.location} · Thuê ~{formatUsd(mkt.monthlyIncomeUsd)}/tháng
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleBuyMarketRealEstate(mkt)}
                        className="shrink-0 rounded-lg bg-emerald-500/25 px-2.5 py-1.5 text-[10.5px] font-bold text-emerald-100 ring-1 ring-inset ring-emerald-400/40 hover:bg-emerald-500/35 tabular-nums"
                      >
                        Mua {formatUsd(mkt.marketPriceUsd, { compact: true })}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {ownedRealEstate.length === 0 ? (
                <div className="rounded-2xl border border-white/[0.07] bg-[#101829]/95 p-4 text-center text-xs text-slate-400">
                  Chưa sở hữu BĐS nào. Nạp file nhân vật có sẵn BĐS hoặc mở “Sàn BĐS thực tế” để mua.
                </div>
              ) : (
                ownedRealEstate.map((prop) => (
                  <div
                    key={prop.id}
                    className="space-y-1.5 rounded-2xl border border-white/[0.08] bg-[#101829]/95 p-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <AssetThumbSlot
                        kind="realestate"
                        title={prop.name}
                        imageData={prop.imageData}
                        onPickImage={() => handleTriggerAssetPhoto('realestate', prop.id)}
                        onRemoveImage={() => handleRemoveAssetPhoto('realestate', prop.id)}
                        onZoom={onOpenLightbox}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[12px] font-bold text-slate-50">
                              {prop.name}
                            </div>
                            <div className="truncate text-[10.5px] text-slate-400">
                              {prop.location}
                              {prop.monthlyIncomeUsd
                                ? ` · Dòng tiền ${formatUsd(prop.monthlyIncomeUsd)}/tháng`
                                : ''}
                            </div>
                          </div>
                          <div className="shrink-0 text-right text-[12px] font-bold text-emerald-300 tabular-nums">
                            {formatUsd(prop.estimatedValueUsd)}
                          </div>
                        </div>
                        {prop.note && (
                          <p className="mt-1 text-[10.5px] text-slate-300/85">{prop.note}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-1.5 border-t border-white/[0.06] pt-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onBridgeToStory(
                            `[Cập nhật từ Showbiz Phone — Tài sản BĐS]\n${mc.name} đang sở hữu "${prop.name}" tại ${prop.location} (định giá thị trường ${formatUsd(prop.estimatedValueUsd)}). Hãy lồng ghép bối cảnh/sinh hoạt liên quan đến bất động sản này vào mạch truyện hiện tại một cách tự nhiên.`,
                          )
                        }
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-white/[0.05] px-2 text-[10.5px] font-semibold text-slate-200 ring-1 ring-inset ring-white/[0.08] hover:bg-white/[0.1]"
                      >
                        <ArrowUpRight className="h-3 w-3 text-emerald-300" />
                        <span>Đưa vào truyện</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSellRealEstate(prop)}
                        className="inline-flex min-h-[30px] items-center rounded-lg bg-rose-500/15 px-2.5 text-[10.5px] font-semibold text-rose-200 ring-1 ring-inset ring-rose-400/30 hover:bg-rose-500/25"
                      >
                        Bán lại
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* GARAGE SECTION */}
          {assetSubView === 'garage' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="text-[11px] text-slate-300">
                  Tổng giá trị Garage:{' '}
                  <span className="font-bold text-amber-300 tabular-nums">
                    {formatUsd(netWorth.garageValueUsd)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCarMarket((v) => !v)}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 text-[11px] font-semibold text-amber-100 ring-1 ring-inset ring-amber-400/40 hover:bg-amber-500/30"
                >
                  <Plus className="h-3 w-3 shrink-0" />
                  <span>{showCarMarket ? 'Đóng Showroom' : 'Showroom xe'}</span>
                </button>
              </div>

              {showCarMarket && (
                <div className="space-y-2 rounded-2xl border border-amber-400/25 bg-[#1b1812]/95 p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-semibold text-amber-200">
                    <span>Showroom xe thực tế</span>
                    <span className="tabular-nums text-amber-300">
                      Số dư: {formatUsd(activeBalance)}
                    </span>
                  </div>
                  <div
                    {...carMarketFilterDrag}
                    className="mobile-h-tabs items-center gap-1 pb-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => setCarMarketFilter('all')}
                      className={`shrink-0 rounded-lg px-2 py-1 text-[10.5px] font-semibold transition-colors whitespace-nowrap ${
                        carMarketFilter === 'all'
                          ? 'bg-amber-500/28 text-amber-50 ring-1 ring-inset ring-amber-400/50'
                          : 'bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                      }`}
                    >
                      Tất cả ({SHOWBIZ_GARAGE_MARKET.length})
                    </button>
                    {VEHICLE_TYPE_OPTIONS.filter(
                      (opt) =>
                        opt.value === 'luxury_coupe' ||
                        SHOWBIZ_GARAGE_MARKET.some((c) => c.vehicleType === opt.value),
                    ).map((opt) => {
                      const count = SHOWBIZ_GARAGE_MARKET.filter(
                        (c) => c.vehicleType === opt.value,
                      ).length;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setCarMarketFilter(opt.value)}
                          className={`shrink-0 rounded-lg px-2 py-1 text-[10.5px] font-semibold transition-colors whitespace-nowrap ${
                            carMarketFilter === opt.value
                              ? 'bg-amber-500/28 text-amber-50 ring-1 ring-inset ring-amber-400/50'
                              : 'bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                          }`}
                        >
                          {opt.label} ({count})
                        </button>
                      );
                    })}
                  </div>
                  {SHOWBIZ_GARAGE_MARKET.filter(
                    (car) =>
                      carMarketFilter === 'all' ||
                      car.vehicleType === carMarketFilter,
                  ).map((car) => (
                    <div
                      key={car.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-black/25 p-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11.5px] font-bold text-slate-100">
                          {car.name}
                        </div>
                        <div className="truncate text-[10px] text-slate-400">
                          {getVehicleTypeLabel(car.vehicleType)} · {car.brand} · {car.color}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleBuyMarketCar(car)}
                        className="shrink-0 rounded-lg bg-amber-500/25 px-2.5 py-1.5 text-[10.5px] font-bold text-amber-100 ring-1 ring-inset ring-amber-400/40 hover:bg-amber-500/35 tabular-nums"
                      >
                        Mua {formatUsd(car.marketPriceUsd, { compact: true })}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {ownedGarage.length === 0 ? (
                <div className="rounded-2xl border border-white/[0.07] bg-[#101829]/95 p-4 text-center text-xs text-slate-400">
                  Garage đang trống. Nạp file nhân vật có sẵn xe hoặc mở “Showroom xe” để mua.
                </div>
              ) : (
                ownedGarage.map((car) => (
                  <div
                    key={car.id}
                    className="space-y-1.5 rounded-2xl border border-white/[0.08] bg-[#101829]/95 p-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <AssetThumbSlot
                        kind="garage"
                        title={car.name}
                        imageData={car.imageData}
                        onPickImage={() => handleTriggerAssetPhoto('garage', car.id)}
                        onRemoveImage={() => handleRemoveAssetPhoto('garage', car.id)}
                        onZoom={onOpenLightbox}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[12px] font-bold text-slate-50">
                              {car.name}
                            </div>
                            <div className="truncate text-[10.5px] text-slate-400">
                              {getVehicleTypeLabel(car.vehicleType)} · {car.brand}
                              {car.color ? ` · ${car.color}` : ''}
                              {car.plateNumber ? ` · Biển ${car.plateNumber}` : ''}
                            </div>
                          </div>
                          <div className="shrink-0 text-right text-[12px] font-bold text-amber-300 tabular-nums">
                            {formatUsd(car.estimatedValueUsd)}
                          </div>
                        </div>
                        {car.note && (
                          <p className="mt-1 text-[10.5px] text-slate-300/85">{car.note}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-1.5 border-t border-white/[0.06] pt-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onBridgeToStory(
                            `[Cập nhật từ Showbiz Phone — Garage]\n${mc.name} lấy chiếc ${car.name}${car.color ? ` màu ${car.color}` : ''} từ garage riêng để di chuyển cho lịch trình tiếp theo. Hãy đưa chi tiết này vào mạch truyện tự nhiên.`,
                          )
                        }
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-white/[0.05] px-2 text-[10.5px] font-semibold text-slate-200 ring-1 ring-inset ring-white/[0.08] hover:bg-white/[0.1]"
                      >
                        <ArrowUpRight className="h-3 w-3 text-amber-300" />
                        <span>Đưa vào truyện</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSellCar(car)}
                        className="inline-flex min-h-[30px] items-center rounded-lg bg-rose-500/15 px-2.5 text-[10.5px] font-semibold text-rose-200 ring-1 ring-inset ring-rose-400/30 hover:bg-rose-500/25"
                      >
                        Sang nhượng
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* STUDIO / EQUIPMENT / CATALOG SECTION */}
          {assetSubView === 'equipment' && (
            <div className="space-y-2.5">
              {/* Top Studio Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div className="text-[11px] text-slate-300">
                  Giá trị Phòng thu đã lắp:{' '}
                  <span className="font-bold text-sky-300 tabular-nums">
                    {formatUsd(studioMetrics.studioValueUsd)}
                  </span>
                  <span className="ml-1.5 text-[10px] text-slate-400">
                    (Tổng kho {formatUsd(netWorth.equipmentValueUsd)})
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStudioRoomOpen((v) => !v)}
                    className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold ring-1 ring-inset ${
                      studioRoomOpen
                        ? 'bg-indigo-500/28 text-indigo-100 ring-indigo-400/45'
                        : 'bg-white/[0.06] text-slate-200 ring-white/[0.12] hover:bg-white/[0.12]'
                    }`}
                  >
                    <Sliders className="h-3 w-3 shrink-0" />
                    <span>{studioRoomOpen ? 'Thu gọn Phòng thu' : 'Mở Phòng thu Studio'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowStudioMarket((v) => !v)}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-sky-500/22 px-2.5 text-[11px] font-semibold text-sky-100 ring-1 ring-inset ring-sky-400/40 hover:bg-sky-500/32"
                  >
                    <ShoppingBag className="h-3 w-3 shrink-0" />
                    <span>{showStudioMarket ? 'Đóng cửa hàng' : 'Cửa hàng Studio'}</span>
                  </button>
                </div>
              </div>

              {/* INTERACTIVE STUDIO ROOM PANEL */}
              {studioRoomOpen && (
                <div className="space-y-2.5 rounded-2xl border border-indigo-400/30 bg-gradient-to-b from-[#131d36]/95 to-[#0c1324]/95 p-3 shadow-lg">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {editingStudioName ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={studioNameDraft}
                            onChange={(e) => setStudioNameDraft(e.target.value)}
                            className="w-full rounded-lg border border-indigo-400/40 bg-black/40 px-2 py-1 text-xs font-bold text-white focus:outline-none"
                            placeholder="Tên phòng thu..."
                          />
                          <button
                            type="button"
                            onClick={handleSaveStudioName}
                            className="rounded-lg bg-emerald-500/25 px-2 py-1 text-[10.5px] font-bold text-emerald-100 ring-1 ring-inset ring-emerald-400/40"
                          >
                            Lưu
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Radio className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
                          <span className="truncate text-[13px] font-extrabold text-white">
                            {studioMetrics.studioName}
                          </span>
                          <span className="rounded-md bg-indigo-500/25 px-1.5 py-0.5 text-[9.5px] font-bold text-indigo-200 ring-1 ring-inset ring-indigo-400/35">
                            {studioMetrics.tierLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setStudioNameDraft(studioMetrics.studioName);
                              setEditingStudioName(true);
                            }}
                            className="text-[10px] text-slate-400 underline hover:text-sky-300"
                          >
                            Đổi tên
                          </button>
                        </div>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] text-slate-300">
                        <span>
                          Định giá phòng thu:{' '}
                          <strong className="text-emerald-300 tabular-nums">
                            {formatUsd(studioMetrics.studioValueUsd)}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          Đang lắp:{' '}
                          <strong className="text-sky-200">
                            {studioMetrics.equippedCount} thiết bị ({studioMetrics.micCount} micro)
                          </strong>
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setRecordDrawerOpen((v) => !v)}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500/90 to-fuchsia-500/90 px-3 text-[11.5px] font-extrabold text-white shadow-md shadow-rose-950/40 transition-transform active:scale-95"
                    >
                      <Mic className="h-3.5 w-3.5" />
                      <span>{recordDrawerOpen ? 'Đóng bảng Thu âm' : 'Thu âm'}</span>
                    </button>
                  </div>

                  {/* Stacked Quality & Technical Stats */}
                  <div className="grid grid-cols-5 gap-1.5 rounded-xl bg-black/30 p-2 ring-1 ring-inset ring-white/[0.06]">
                    {[
                      { label: 'Âm thanh', val: studioMetrics.audioQualityScore, color: 'text-emerald-300' },
                      { label: 'Vocal', val: studioMetrics.vocalClarityScore, color: 'text-sky-300' },
                      { label: 'Mix', val: studioMetrics.mixScore, color: 'text-indigo-300' },
                      { label: 'Master', val: studioMetrics.masterScore, color: 'text-fuchsia-300' },
                      { label: 'Phối khí', val: studioMetrics.arrangementScore, color: 'text-amber-300' },
                    ].map((st) => (
                      <div key={st.label} className="text-center">
                        <div className="text-[9.5px] text-slate-400">{st.label}</div>
                        <div className={`text-[13px] font-extrabold tabular-nums ${st.color}`}>
                          {st.val}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* RECORDING -> MIX -> MASTER -> .WAV DRAWER */}
                  {recordDrawerOpen && (
                    <div className="space-y-2 rounded-xl border border-rose-400/35 bg-[#150f24]/95 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-rose-200">
                          <Mic className="h-3.5 w-3.5 text-rose-400" />
                          <span>Thu âm → Phối khí → Mix → Master → Xuất .wav</span>
                        </div>
                        <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200 tabular-nums">
                          Dự kiến {previewWavQuality}/100 điểm
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                        <input
                          type="text"
                          value={wavTitle}
                          onChange={(e) => setWavTitle(e.target.value)}
                          placeholder="Tên bản thu / bài hát..."
                          className="sm:col-span-2 rounded-lg border border-white/10 bg-black/35 px-2.5 py-1.5 text-[11.5px] text-white placeholder-slate-500 focus:border-rose-400/50 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={wavGenre}
                          onChange={(e) => setWavGenre(e.target.value)}
                          placeholder="Thể loại (VD: R&B, Rap)"
                          className="rounded-lg border border-white/10 bg-black/35 px-2.5 py-1.5 text-[11.5px] text-white placeholder-slate-500 focus:border-rose-400/50 focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-300">
                          <Clock className="h-3 w-3 text-amber-300" />
                          Thời gian làm việc:
                        </span>
                        {[60, 120, 180, 240, 360].map((mins) => (
                          <button
                            key={mins}
                            type="button"
                            onClick={() => setWavDurationMinutes(mins)}
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                              wavDurationMinutes === mins
                                ? 'bg-amber-500/25 text-amber-100 ring-1 ring-inset ring-amber-400/45'
                                : 'bg-white/[0.06] text-slate-300 hover:bg-white/[0.12]'
                            }`}
                          >
                            {formatStudioDurationLabel(mins)}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/[0.05] px-2 py-1 text-amber-200">
                          <input
                            type="checkbox"
                            checked={wavDoArrange}
                            onChange={(e) => setWavDoArrange(e.target.checked)}
                            className="h-3.5 w-3.5 rounded"
                          />
                          <span>Phối khí (+5)</span>
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/[0.05] px-2 py-1 text-indigo-200">
                          <input
                            type="checkbox"
                            checked={wavDoMix}
                            onChange={(e) => setWavDoMix(e.target.checked)}
                            className="h-3.5 w-3.5 rounded"
                          />
                          <span>Mix (+6)</span>
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/[0.05] px-2 py-1 text-fuchsia-200">
                          <input
                            type="checkbox"
                            checked={wavDoMaster}
                            onChange={(e) => setWavDoMaster(e.target.checked)}
                            className="h-3.5 w-3.5 rounded"
                          />
                          <span>Master (+7)</span>
                        </label>
                      </div>

                      <input
                        type="text"
                        value={wavArrangementNote}
                        onChange={(e) => setWavArrangementNote(e.target.value)}
                        placeholder="Ghi chú phối khí / beat / vocal layer (tùy chọn)..."
                        className="w-full rounded-lg border border-white/10 bg-black/35 px-2.5 py-1.5 text-[11px] text-slate-100 placeholder-slate-500 focus:border-rose-400/50 focus:outline-none"
                      />

                      {/* Featuring (ft.) & Cover Art Bundle */}
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        <input
                          type="text"
                          value={wavFeaturingArtist}
                          onChange={(e) => setWavFeaturingArtist(e.target.value)}
                          placeholder="Nghệ sĩ kết hợp ft. (tùy chọn, VD: Jennie, SZA...)"
                          className="w-full rounded-lg border border-white/10 bg-black/35 px-2.5 py-1.5 text-[11px] text-slate-100 placeholder-slate-500 focus:border-fuchsia-400/50 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={wavFeaturingRole}
                          onChange={(e) => setWavFeaturingRole(e.target.value)}
                          placeholder="Vai trò ft. (VD: Verse 2, Hook, Producer...)"
                          className="w-full rounded-lg border border-white/10 bg-black/35 px-2.5 py-1.5 text-[11px] text-slate-100 placeholder-slate-500 focus:border-fuchsia-400/50 focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.08] bg-black/30 p-2">
                        <input
                          ref={wavCoverInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) void handlePickWavCover(f);
                          }}
                        />
                        {wavCoverThumb || wavCoverAvatar ? (
                          <img
                            src={wavCoverThumb || wavCoverAvatar}
                            alt="Ảnh bìa .wav"
                            className="aspect-square h-10 w-10 shrink-0 rounded-lg bg-slate-900 object-cover object-[50%_18%] ring-1 ring-white/15"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-slate-400">
                            <Camera className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => wavCoverInputRef.current?.click()}
                              className="rounded-md bg-sky-500/22 px-2 py-0.5 text-[10px] font-semibold text-sky-100 hover:bg-sky-500/32"
                            >
                              {wavCoverAvatar ? 'Đổi ảnh bìa' : '+ Chọn ảnh bìa (.wav)'}
                            </button>
                            {wavCoverAvatar && (
                              <button
                                type="button"
                                onClick={() => {
                                  setWavCoverAvatar(undefined);
                                  setWavCoverThumb(undefined);
                                }}
                                className="rounded-md bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-200 hover:bg-rose-500/30"
                              >
                                Gỡ ảnh
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            value={wavCoverDesc}
                            onChange={(e) => setWavCoverDesc(e.target.value)}
                            placeholder="Mô tả ngắn ảnh bìa thật (để cắt cảnh NPC mô tả đúng, không bịa)..."
                            className="w-full rounded-md border border-white/10 bg-black/40 px-2 py-1 text-[10.5px] text-slate-100 placeholder-slate-500 focus:border-sky-400/50 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10.5px] text-slate-300">
                          <span>Lời bài hát đầy đủ (Full Lyrics — lưu trọn bài vào .wav)</span>
                          <span className="text-[10px] text-sky-300 tabular-nums">
                            {wavLyrics.trim()
                              ? `${wavLyrics.trim().split(/\r?\n/).filter((l) => l.trim()).length} dòng`
                              : 'Giữ nguyên toàn bộ Verse / Chorus / Bridge'}
                          </span>
                        </div>
                        <textarea
                          rows={4}
                          value={wavLyrics}
                          onChange={(e) => setWavLyrics(e.target.value)}
                          placeholder="Dán toàn bộ lời bài hát (Full Lyrics) vào đây — sẽ lưu nguyên vẹn sang Distro và khi cắt cảnh NPC nghe trọn bài..."
                          className="w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-[11.5px] leading-relaxed text-slate-100 placeholder-slate-500 focus:border-rose-400/50 focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[10.5px] text-slate-200">
                          <input
                            type="checkbox"
                            checked={wavBridgeToStory}
                            onChange={(e) => setWavBridgeToStory(e.target.checked)}
                            className="h-3.5 w-3.5 rounded"
                          />
                          <span>Đưa vào truyện thành 1 lượt thu âm / mix / master / phối khí</span>
                        </label>
                        <button
                          type="button"
                          onClick={handleCreateStudioWav}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-emerald-500/28 px-3 text-[11px] font-extrabold text-emerald-100 ring-1 ring-inset ring-emerald-400/45 hover:bg-emerald-500/38"
                        >
                          <FileAudio className="h-3.5 w-3.5" />
                          <span>Hoàn tất &amp; Xuất file .wav</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* EQUIPPED SLOTS INSIDE STUDIO */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10.5px] font-semibold text-indigo-200">
                      <span>Thiết bị đang trang bị trong Phòng thu ({studioMetrics.equippedItems.length})</span>
                      <span className="text-[10px] text-slate-400">Hỗ trợ nhiều micro &amp; dàn gear cùng lúc</span>
                    </div>
                    {studioMetrics.equippedItems.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-white/15 bg-black/20 p-2.5 text-center text-[11px] text-slate-400">
                        Phòng thu chưa lắp thiết bị nào. Bấm “Lắp vào Phòng thu” ở danh sách đồ đã mua bên dưới hoặc mua thêm từ Cửa hàng Studio.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-1.5">
                        {studioMetrics.equippedItems.map((eq) => (
                          <div
                            key={eq.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/[0.07] px-2.5 py-2"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded bg-indigo-500/30 px-1.5 py-0.5 text-[9.5px] font-bold text-indigo-100">
                                  {STUDIO_SLOT_LABELS[eq.resolvedSlot]}
                                </span>
                                <span className="truncate text-[11.5px] font-bold text-white">
                                  {eq.name}
                                </span>
                              </div>
                              <div className="mt-0.5 text-[10px] text-emerald-200/90 tabular-nums">
                                +{formatUsd(eq.estimatedValueUsd)} · Âm thanh +{eq.resolvedQuality} · Mix +{eq.resolvedMix} · Master +{eq.resolvedMaster} · Phối +{eq.resolvedArrangement}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleToggleEquipStudioGear(eq)}
                              className="shrink-0 rounded-lg bg-white/[0.08] px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-rose-500/25 hover:text-rose-100"
                            >
                              Tháo ra
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* UNEQUIPPED OWNED GEAR READY TO INSTALL */}
                  {studioMetrics.unequippedItems.length > 0 && (
                    <div className="space-y-1.5 border-t border-white/[0.07] pt-2">
                      <div className="text-[10.5px] font-semibold text-amber-200">
                        Đồ đã mua chưa lắp vào Phòng thu ({studioMetrics.unequippedItems.length})
                      </div>
                      <div className="grid grid-cols-1 gap-1.5">
                        {studioMetrics.unequippedItems.map((eq) => (
                          <div
                            key={eq.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/20 bg-amber-500/[0.06] px-2.5 py-1.5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[11px] font-bold text-slate-100">
                                {eq.name}
                              </div>
                              <div className="text-[10px] text-slate-400 tabular-nums">
                                {STUDIO_SLOT_LABELS[eq.resolvedSlot]} · {formatUsd(eq.estimatedValueUsd)} · +{eq.resolvedQuality} điểm âm thanh
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleToggleEquipStudioGear(eq)}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500/25 px-2.5 py-1 text-[10.5px] font-bold text-emerald-100 ring-1 ring-inset ring-emerald-400/40 hover:bg-emerald-500/35"
                            >
                              <Wrench className="h-3 w-3" />
                              <span>Lắp vào Phòng thu</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* STUDIO .WAV FILES ARCHIVE */}
                  <div className="space-y-1.5 border-t border-white/[0.08] pt-2">
                    <div className="flex items-center justify-between text-[10.5px] font-semibold text-sky-200">
                      <span className="inline-flex items-center gap-1">
                        <FileAudio className="h-3.5 w-3.5 text-sky-300" />
                        Kho file .wav Phòng thu ({studioWavFiles.length})
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Chọn trực tiếp tại Distro để phát hành
                      </span>
                    </div>

                    {studioWavFiles.length === 0 ? (
                      <div className="rounded-xl bg-black/25 px-3 py-2.5 text-center text-[10.5px] text-slate-400">
                        Chưa có file .wav nào. Bấm nút <strong className="text-rose-300">Thu âm</strong> ở trên để thu bài, dán lyric và xuất file .wav.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {studioWavFiles.map((wav) => {
                          const isExp = expandedWavId === wav.id;
                          const lyricLineCount = (wav.lyrics || '')
                            .split(/\r?\n/)
                            .map((l) => l.trim())
                            .filter(Boolean).length;
                          const thumbSrc = wav.coverThumbData || wav.coverAvatarData;
                          return (
                            <div
                              key={wav.id}
                              className="space-y-1.5 rounded-xl border border-sky-400/22 bg-[#0b1324]/95 p-2.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex min-w-0 flex-1 items-start gap-2">
                                  {thumbSrc && (
                                    <img
                                      src={thumbSrc}
                                      alt={wav.title}
                                      loading="lazy"
                                      decoding="async"
                                      className="h-10 w-10 aspect-square shrink-0 rounded-lg object-cover object-[50%_18%] ring-1 ring-white/15"
                                    />
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="truncate text-[11.5px] font-extrabold text-white">
                                        {wav.fileName}
                                      </span>
                                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-200 tabular-nums">
                                        {wav.audioQualityScore}/100
                                      </span>
                                      {wav.featuringArtist && (
                                        <span className="rounded bg-fuchsia-500/22 px-1.5 py-0.5 text-[9.5px] font-bold text-fuchsia-100">
                                          ft. {wav.featuringArtist}
                                        </span>
                                      )}
                                      {wav.releasedToDistro && (
                                        <span className="rounded bg-sky-500/25 px-1.5 py-0.5 text-[9.5px] font-bold text-sky-100">
                                          Đã lên Distro
                                        </span>
                                      )}
                                    </div>
                                    <div className="mt-0.5 text-[10px] text-slate-400">
                                      “{wav.title}”
                                      {wav.featuringArtist
                                        ? ` (ft. ${wav.featuringArtist}${wav.featuringRole ? ` · ${wav.featuringRole}` : ''})`
                                        : ''}{' '}
                                      · {wav.genre} · {wav.durationLabel}
                                      {wav.storyTimeLabel ? ` · ${wav.storyTimeLabel}` : ''}
                                    </div>
                                    {wav.coverDescription && (
                                      <div className="mt-0.5 truncate text-[9.5px] text-sky-300/90">
                                        Ảnh bìa: {wav.coverDescription}
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setExpandedWavId(isExp ? null : wav.id)}
                                  className="shrink-0 rounded-lg bg-white/[0.06] px-2 py-1 text-[10px] text-slate-300 hover:bg-white/[0.12]"
                                >
                                  {isExp
                                    ? 'Ẩn lyric'
                                    : lyricLineCount > 0
                                      ? `Full lyric (${lyricLineCount} dòng)`
                                      : 'Xem lyric'}
                                </button>
                              </div>

                              {/* Interactive Mix / Master / Phối khí stage toggles */}
                              <div className="flex flex-wrap items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleToggleWavStage(wav, 'arrange')}
                                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                    wav.arrangementStatus === 'arranged'
                                      ? 'bg-amber-500/22 text-amber-100 ring-1 ring-inset ring-amber-400/40'
                                      : 'bg-white/[0.05] text-slate-400'
                                  }`}
                                >
                                  {wav.arrangementStatus === 'arranged' && <Check className="h-2.5 w-2.5" />}
                                  <span>{wav.arrangementStatus === 'arranged' ? 'Đã phối khí' : 'Chưa phối khí'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleWavStage(wav, 'mix')}
                                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                    wav.mixStatus === 'mixed'
                                      ? 'bg-indigo-500/22 text-indigo-100 ring-1 ring-inset ring-indigo-400/40'
                                      : 'bg-white/[0.05] text-slate-400'
                                  }`}
                                >
                                  {wav.mixStatus === 'mixed' && <Check className="h-2.5 w-2.5" />}
                                  <span>{wav.mixStatus === 'mixed' ? 'Đã Mix' : 'Chưa Mix'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleWavStage(wav, 'master')}
                                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                    wav.masterStatus === 'mastered'
                                      ? 'bg-fuchsia-500/22 text-fuchsia-100 ring-1 ring-inset ring-fuchsia-400/40'
                                      : 'bg-white/[0.05] text-slate-400'
                                  }`}
                                >
                                  {wav.masterStatus === 'mastered' && <Check className="h-2.5 w-2.5" />}
                                  <span>{wav.masterStatus === 'mastered' ? 'Đã Master' : 'Chưa Master'}</span>
                                </button>
                              </div>

                              {isExp && (
                                <div className="max-h-60 overflow-y-auto rounded-lg bg-black/35 p-2.5 text-[10.5px] leading-relaxed text-slate-200">
                                  {wav.lyrics && wav.lyrics.trim() ? (
                                    <pre className="whitespace-pre-wrap font-sans text-[10.5px] leading-relaxed text-slate-200">
                                      {wav.lyrics.trim()}
                                    </pre>
                                  ) : (
                                    <div className="text-slate-400">Chưa nhập lyric cho bản thu này.</div>
                                  )}
                                </div>
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-white/[0.06] pt-1.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {onOpenDistributorWithWav && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenDistributorWithWav(wav.id)}
                                      className="inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-sky-500/25 px-2.5 text-[10.5px] font-bold text-sky-100 ring-1 ring-inset ring-sky-400/40 hover:bg-sky-500/35"
                                    >
                                      <Upload className="h-3 w-3" />
                                      <span>Gửi sang Distro</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const fullLyric = (wav.lyrics || '').trim();
                                      const ftLine = wav.featuringArtist
                                        ? `\n- Hợp tác Featuring (ft.): ${wav.featuringArtist}${wav.featuringRole ? ` (${wav.featuringRole})` : ''}`
                                        : '';
                                      const coverLine = wav.coverDescription
                                        ? `\n- Ảnh bìa thật đã lưu: ${wav.coverDescription}`
                                        : wav.coverAvatarData || wav.coverThumbData
                                          ? '\n- Ảnh bìa: Đã đính kèm ảnh bìa chính thức (không tự bịa mô tả ảnh bìa khác).'
                                          : '';
                                      onBridgeToStory(
                                        `[Phòng thu Studio — Nghe trọn bài file ${wav.fileName}]\n${mc.name} mở file ${wav.fileName} ("${wav.title}" · ${wav.genre} · Chất lượng ${wav.audioQualityScore}/100 · Phối khí: ${wav.arrangementStatus === 'arranged' ? 'Đã phối' : 'Bản nháp'} / Mix: ${wav.mixStatus === 'mixed' ? 'Đã mix' : 'Thô'} / Master: ${wav.masterStatus === 'mastered' ? 'Đã master' : 'Chưa'}).${ftLine}${coverLine}\n${fullLyric ? `TOÀN BỘ LYRIC CHÍNH THỨC (NPC được nghe trọn vẹn từ đầu đến cuối — không cắt 4 bar, phản hồi tự nhiên theo cá tính riêng và đúng mối quan hệ trong truyện):\n${fullLyric}` : ''}`,
                                      );
                                    }}
                                    className="inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-white/[0.06] px-2 text-[10px] font-semibold text-slate-200 hover:bg-white/[0.12]"
                                  >
                                    <ArrowUpRight className="h-3 w-3 text-sky-300" />
                                    <span>Đưa vào truyện</span>
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateEconomy((prev) =>
                                      deleteShowbizStudioWavFile(prev, wav.id),
                                    )
                                  }
                                  className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                                  title="Xóa file .wav"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {showStudioMarket && (
                <div className="space-y-1.5 rounded-2xl border border-sky-400/25 bg-[#0e172a]/95 p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-semibold text-sky-200">
                    <span>
                      Cửa hàng Studio &amp; Thiết bị ({accountMode === 'company' ? 'Quỹ công ty' : 'TK Cá nhân'})
                    </span>
                    <span className="tabular-nums text-sky-300">
                      Số dư: {formatUsd(activeBalance)}
                    </span>
                  </div>
                  {SHOWBIZ_STUDIO_EQUIPMENT_MARKET.map((item) => {
                    const canAfford = activeBalance >= item.marketPriceUsd;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-black/25 p-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold text-sky-200">
                              {STUDIO_SLOT_LABELS[item.slotType]}
                            </span>
                            <span className="truncate text-[11.5px] font-bold text-slate-100">
                              {item.name}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-[10px] text-emerald-300/90">
                            Âm thanh +{item.audioQualityBonus} · Mix +{item.mixBonus} · Master +{item.masterBonus} · Phối +{item.arrangementBonus}
                          </div>
                          <div className="truncate text-[10px] text-slate-400">
                            {item.note}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => handleBuyMarketStudio(item)}
                          className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[10.5px] font-bold ring-1 ring-inset tabular-nums ${
                            canAfford
                              ? 'bg-sky-500/25 text-sky-100 ring-sky-400/40 hover:bg-sky-500/35'
                              : 'cursor-not-allowed bg-white/[0.04] text-slate-500 ring-white/[0.08]'
                          }`}
                        >
                          Mua -{formatUsd(item.marketPriceUsd, { compact: true })}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="rounded-2xl border border-white/[0.08] bg-[#101829]/95 p-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-sky-200">
                    Mua tùy chỉnh hoặc ghi nhận Studio / Catalog
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[10.5px] text-slate-300">
                    <input
                      type="checkbox"
                      checked={newEqPurchaseReal}
                      onChange={(e) => setNewEqPurchaseReal(e.target.checked)}
                      className="h-3.5 w-3.5 rounded"
                    />
                    <span>Trừ tiền thật từ {accountMode === 'company' ? 'Quỹ Cty' : 'TK Cá nhân'}</span>
                  </label>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  <input
                    type="text"
                    value={newEqName}
                    onChange={(e) => setNewEqName(e.target.value)}
                    placeholder="VD: Phòng thu Wav LAB, Micro U87, Catalog Master..."
                    className="sm:col-span-2 rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-[11.5px] text-slate-100 placeholder-slate-500 focus:border-sky-400/50 focus:outline-none"
                  />
                  <select
                    value={newEqCat}
                    onChange={(e) =>
                      setNewEqCat(
                        e.target.value as PersonalStudioEquipmentItem['category'],
                      )
                    }
                    className="rounded-lg border border-white/10 bg-[#0b1322] px-2 py-1.5 text-[11px] text-slate-100 focus:border-sky-400/50 focus:outline-none"
                  >
                    <option value="studio">Studio</option>
                    <option value="equipment">Thiết bị / Micro</option>
                    <option value="catalog">Catalog nhạc</option>
                    <option value="instrument">Nhạc cụ</option>
                    <option value="rights">Bản quyền</option>
                    <option value="other">Khác</option>
                  </select>
                </div>
                <div className="flex items-center gap-1.5">
                  <CurrencyInput
                    value={newEqValue}
                    onChangeValue={setNewEqValue}
                    placeholder="Giá trị USD (VD: 15.000)"
                    className="flex-1 rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-[11.5px] text-slate-100 placeholder-slate-500 focus:border-sky-400/50 focus:outline-none tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={handleAddEquipment}
                    className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-sky-500/24 px-3 text-[11px] font-bold text-sky-100 ring-1 ring-inset ring-sky-400/40 hover:bg-sky-500/35"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{newEqPurchaseReal ? 'Mua & Lưu' : 'Ghi nhận'}</span>
                  </button>
                </div>
              </div>

              {ownedEquipment.length === 0 ? (
                <div className="rounded-2xl border border-white/[0.07] bg-[#101829]/95 p-4 text-center text-xs text-slate-400">
                  Chưa có thiết bị / phòng thu / catalog nào được khai báo.
                </div>
              ) : (
                ownedEquipment.map((eq) => {
                  const meta = inferStudioGearMetadata(eq);
                  return (
                    <div
                      key={eq.id}
                      className="space-y-1.5 rounded-2xl border border-white/[0.08] bg-[#101829]/95 p-2.5"
                    >
                      <div className="flex items-start gap-2.5">
                        <AssetThumbSlot
                          kind="equipment"
                          title={eq.name}
                          imageData={eq.imageData}
                          onPickImage={() => handleTriggerAssetPhoto('equipment', eq.id)}
                          onRemoveImage={() => handleRemoveAssetPhoto('equipment', eq.id)}
                          onZoom={onOpenLightbox}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="truncate text-[12px] font-bold text-slate-100">
                                  {eq.name}
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                                    meta.isEquipped
                                      ? 'bg-emerald-500/22 text-emerald-200'
                                      : 'bg-amber-500/18 text-amber-200'
                                  }`}
                                >
                                  {meta.isEquipped ? 'Đang lắp trong Studio' : 'Trong kho'}
                                </span>
                              </div>
                              <div className="text-[10.5px] text-slate-400">
                                {STUDIO_SLOT_LABELS[meta.slotType]} · Âm thanh +{meta.audioQualityBonus}
                                {eq.note ? ` · ${eq.note}` : ''}
                              </div>
                            </div>
                            <div className="shrink-0 text-right text-[12px] font-bold text-sky-300 tabular-nums">
                              {formatUsd(eq.estimatedValueUsd)}
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-white/[0.06] pt-1.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleEquipStudioGear(eq)}
                            className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2.5 text-[10.5px] font-semibold ring-1 ring-inset ${
                              meta.isEquipped
                                ? 'bg-indigo-500/20 text-indigo-100 ring-indigo-400/35 hover:bg-indigo-500/30'
                                : 'bg-emerald-500/22 text-emerald-100 ring-emerald-400/40 hover:bg-emerald-500/32'
                            }`}
                          >
                            <Wrench className="h-3 w-3" />
                            <span>{meta.isEquipped ? 'Tháo khỏi Studio' : 'Lắp vào Studio'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onBridgeToStory(
                                `[Cập nhật từ Showbiz Phone — Studio & Thiết bị]\n${mc.name} làm việc với "${eq.name}" (${STUDIO_SLOT_LABELS[meta.slotType]}, trị giá ${formatUsd(eq.estimatedValueUsd)}) trong phòng thu riêng. Hãy đưa chi tiết này vào mạch truyện hiện tại một cách tự nhiên.`,
                              )
                            }
                            className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-white/[0.05] px-2 text-[10.5px] font-semibold text-slate-200 ring-1 ring-inset ring-white/[0.08] hover:bg-white/[0.1]"
                          >
                            <ArrowUpRight className="h-3 w-3 text-sky-300" />
                            <span>Đưa vào truyện</span>
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {eq.estimatedValueUsd > 0 && (
                            <button
                              type="button"
                              onClick={() => handleSellEquipment(eq)}
                              className="inline-flex min-h-[30px] items-center rounded-lg bg-emerald-500/15 px-2.5 text-[10.5px] font-semibold text-emerald-200 ring-1 ring-inset ring-emerald-400/30 hover:bg-emerald-500/25"
                            >
                              Thanh lý
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateEconomy((prev) =>
                                removePersonalEquipmentItem(prev, eq.id),
                              )
                            }
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                            title="Xóa khỏi danh sách"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* COMPACT VENTURES LIST */}
      {innerTab === 'ventures' && (
        <div className="space-y-2">
          {economy.ventures.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.07] bg-[#101829]/95 p-4 text-center text-xs text-slate-400">
              Chưa có dự án nào. Bấm “Mở dự án” để khởi tạo MV, thương hiệu thời trang, studio hoặc sự kiện.
            </div>
          ) : (
            economy.ventures.map((v) => {
              const isExited = v.status === 'exited';
              const profitPos = v.totalProfitUsd >= 0;
              return (
                <div
                  key={v.id}
                  className={`space-y-2 rounded-2xl border p-2.5 sm:p-3 ${
                    isExited
                      ? 'border-white/[0.06] bg-[#0d1422]/80 opacity-75'
                      : 'border-white/[0.08] bg-[#101829]/95'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <h4 className="truncate text-[12.5px] font-bold text-slate-50">
                          {v.name}
                        </h4>
                        <span className="text-[10px] font-medium text-sky-300">
                          {getBusinessCategoryLabel(v.category)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10.5px] text-slate-400 tabular-nums">
                        <span>{v.account === 'company' ? 'Công ty' : 'Cá nhân'}</span>
                        <span>·</span>
                        <span>Vốn {formatUsd(v.investedUsd, { compact: true })}</span>
                        <span>·</span>
                        <span>{v.cyclesSettled} kỳ</span>
                      </div>
                    </div>

                    <div className="shrink-0 text-right tabular-nums">
                      <div className="text-[12.5px] font-bold text-slate-50">
                        {formatUsd(v.valuationUsd)}
                      </div>
                      <div
                        className={`inline-flex items-center gap-0.5 text-[10.5px] font-semibold ${
                          profitPos ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {profitPos ? (
                          <TrendingUp className="h-3 w-3 shrink-0" />
                        ) : (
                          <TrendingDown className="h-3 w-3 shrink-0" />
                        )}
                        <span>
                          {formatUsd(v.totalProfitUsd, { signed: true })}
                        </span>
                      </div>
                    </div>
                  </div>

                  {v.lastStoryImpact && (
                    <p className="truncate text-[10.5px] text-slate-300/90">
                      {v.lastStoryImpact}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-white/[0.06] pt-2">
                    <button
                      type="button"
                      onClick={() => handleBridgeVenture(v)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-white/[0.05] px-2.5 text-[11px] font-semibold text-slate-200 ring-1 ring-inset ring-white/[0.08] hover:bg-white/[0.1]"
                    >
                      <ArrowUpRight className="h-3 w-3 shrink-0 text-emerald-300" />
                      <span>Đưa vào truyện</span>
                    </button>

                    {!isExited ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleExitVenture(v)}
                          className="inline-flex min-h-[34px] items-center rounded-xl bg-white/[0.05] px-2.5 text-[11px] font-semibold text-slate-300 ring-1 ring-inset ring-white/[0.08] hover:bg-rose-500/20 hover:text-rose-100"
                        >
                          Thoái vốn
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSettleVenture(v)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-emerald-500/22 px-2.5 text-[11px] font-bold text-emerald-100 ring-1 ring-inset ring-emerald-400/40 hover:bg-emerald-500/32"
                        >
                          <Sparkles className="h-3 w-3 shrink-0" />
                          <span>Chốt kỳ thu tiền</span>
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] font-semibold text-slate-400">
                        Đã thoái vốn
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* COMPACT TRANSACTION LEDGER */}
      {innerTab === 'ledger' && (
        <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101829]/95">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-3 py-2">
            <div className="inline-flex items-center gap-1">
              {(
                [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'in', label: 'Thu (+)' },
                  { id: 'out', label: 'Chi (-)' },
                ] as const
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setLedgerDirection(d.id)}
                  className={`min-h-[26px] rounded-lg px-2 text-[10.5px] font-semibold ${
                    ledgerDirection === d.id
                      ? d.id === 'in'
                        ? 'bg-emerald-500/22 text-emerald-100'
                        : d.id === 'out'
                          ? 'bg-rose-500/22 text-rose-100'
                          : 'bg-white/[0.1] text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <div className="inline-flex items-center gap-1">
              {(
                [
                  { id: 'all', label: 'Mọi TK' },
                  { id: 'personal', label: 'Cá nhân' },
                  { id: 'company', label: 'Công ty' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLedgerFilter(f.id)}
                  className={`min-h-[26px] rounded-lg px-2 text-[10.5px] font-semibold ${
                    ledgerFilter === f.id
                      ? 'bg-sky-500/22 text-sky-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-white/[0.05]">
            {displayedTransactions.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                Chưa có giao dịch nào trong mục này.
              </div>
            ) : (
              displayedTransactions.map((tx) => {
                const isIn = tx.amountUsd >= 0;
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-2 px-3 py-2"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <div
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                          isIn
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {isIn ? (
                          <ArrowDownLeft className="h-3.5 w-3.5" />
                        ) : (
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11.5px] font-semibold text-slate-100">
                          {tx.title}
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-slate-400">
                          <span className="shrink-0">
                            {tx.account === 'company' ? 'Công ty' : 'Cá nhân'}
                          </span>
                          {tx.note && (
                            <>
                              <span>·</span>
                              <span className="truncate">{tx.note}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`shrink-0 text-right text-[11.5px] font-bold tabular-nums ${
                        isIn ? 'text-emerald-400' : 'text-rose-300'
                      }`}
                    >
                      {formatUsd(tx.amountUsd, { signed: true })}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {visibleTransactions.length > 8 && (
            <button
              type="button"
              onClick={() => setLedgerExpanded((v) => !v)}
              className="flex min-h-[36px] w-full items-center justify-center gap-1 border-t border-white/[0.06] bg-white/[0.02] text-[11px] font-semibold text-sky-300 transition-colors hover:bg-white/[0.05]"
            >
              <span>
                {ledgerExpanded
                  ? 'Thu gọn sao kê'
                  : `Xem thêm ${Math.min(40, visibleTransactions.length) - 8} giao dịch`}
              </span>
              {ledgerExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>
      )}
    </div>
  );
});
