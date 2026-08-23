"use client";

// Як оилаи икон барои тамоми BuildHub — Lucide (MIT), штрихи 1.75px.
//
// *** ЧАРО ИН ҚАБАТ, НА ВОРИДОТИ МУСТАҚИМ ***
// Ҳар икон дар маҳсулот ҳамон андоза (20px дар меню, 16px дар тугма) ва ҳамон
// штрих дорад. Агар ҳар файл `lucide-react`-ро мустақиман ворид кунад, ин
// қоида дар 50 ҷой такрор мешавад ва дар 51-ум шикаста мешавад. Ин ҷо ЯК
// рӯйхати кураташуда аст; иконе, ки ин ҷо нест, дар маҳсулот нест.
//
// Ҳар икон `aria-hidden="true"` аст — маъно аз матни ҳамсоя меояд (§28).
// Тугмаи танҳо-икон бояд `aria-label` дошта бошад; ин вазифаи даъваткунанда.

import type { ComponentType, SVGProps } from "react";
import type { LucideProps } from "lucide-react";
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Bell,
  Blocks,
  Boxes,
  Bug,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  CircleUser,
  ClipboardCheck,
  Clock,
  Construction,
  Copy,
  CreditCard,
  Download,
  DraftingCompass,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Filter,
  FolderKanban,
  GitBranch,
  Globe,
  Grid3x3,
  Hammer,
  Handshake,
  HardHat,
  Home,
  Image,
  Inbox,
  Info,
  KeyRound,
  Landmark,
  Languages,
  LayoutDashboard,
  Layers,
  LifeBuoy,
  ListChecks,
  Lock,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  Minus,
  MoreHorizontal,
  Package,
  PanelLeft,
  Paperclip,
  Pencil,
  Plug,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Ruler,
  ScrollText,
  Search,
  Send,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Star,
  Sun,
  Trash2,
  TrendingDown,
  TrendingUp,
  Truck,
  Upload,
  UserRound,
  Users,
  UsersRound,
  Wallet,
  Warehouse,
  WifiOff,
  Wrench,
  X,
} from "lucide-react";

export type BhIconProps = SVGProps<SVGSVGElement> & {
  /** Андоза дар px; пешфарз 20. */
  size?: number;
  /** Ғафсии штрих; пешфарз 1.75. */
  strokeWidth?: number;
};

type LucideComponent = ComponentType<LucideProps>;

function wrap(Component: LucideComponent): (props: BhIconProps) => JSX.Element {
  const Icon = ({ size = 20, strokeWidth = 1.75, className, style }: BhIconProps) => (
    <Component
      size={size}
      strokeWidth={strokeWidth}
      absoluteStrokeWidth
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    />
  );
  return Icon;
}

/** Навигатсия ва модулҳо. */
export const IconDashboard = wrap(LayoutDashboard);
export const IconExecutive = wrap(BarChart3);
export const IconProjects = wrap(FolderKanban);
export const IconInventory = wrap(Building2);
export const IconCrm = wrap(Handshake);
export const IconConstruction = wrap(HardHat);
export const IconProcurement = wrap(ShoppingCart);
export const IconWarehouse = wrap(Warehouse);
export const IconEquipment = wrap(Wrench);
export const IconFinance = wrap(Landmark);
export const IconCustomers = wrap(UsersRound);
export const IconWorkforce = wrap(Users);
export const IconDocuments = wrap(FileText);
export const IconMembers = wrap(CircleUser);
export const IconBranches = wrap(GitBranch);
export const IconAudit = wrap(ScrollText);
export const IconSettings = wrap(Settings);
export const IconIntegrations = wrap(Plug);
export const IconNotifications = wrap(Bell);
export const IconHome = wrap(Home);
export const IconInbox = wrap(Inbox);
export const IconCompliance = wrap(ShieldCheck);
export const IconSupport = wrap(LifeBuoy);
export const IconAnnouncements = wrap(Megaphone);
export const IconWebsite = wrap(Globe);

/** Амалҳо. */
export const IconMenu = wrap(Menu);
export const IconClose = wrap(X);
export const IconSidebar = wrap(PanelLeft);
export const IconSearch = wrap(Search);
export const IconAdd = wrap(Plus);
export const IconCheck = wrap(Check);
export const IconEdit = wrap(Pencil);
export const IconDelete = wrap(Trash2);
export const IconCopy = wrap(Copy);
export const IconDownload = wrap(Download);
export const IconUpload = wrap(Upload);
export const IconPrint = wrap(Printer);
export const IconSend = wrap(Send);
export const IconRefresh = wrap(RefreshCw);
export const IconFilter = wrap(Filter);
export const IconMore = wrap(MoreHorizontal);
export const IconExternal = wrap(ExternalLink);
export const IconLogout = wrap(LogOut);
export const IconLanguage = wrap(Languages);
export const IconShow = wrap(Eye);
export const IconHide = wrap(EyeOff);
export const IconAttachment = wrap(Paperclip);
export const IconPhoto = wrap(Image);
export const IconLock = wrap(Lock);
export const IconKey = wrap(KeyRound);
export const IconStar = wrap(Star);

/** Самт. */
export const IconBack = wrap(ArrowLeft);
export const IconForward = wrap(ArrowRight);
export const IconUp = wrap(ArrowUp);
export const IconDown = wrap(ArrowDown);
export const IconChevronDown = wrap(ChevronDown);
export const IconChevronUp = wrap(ChevronUp);
export const IconChevronLeft = wrap(ChevronLeft);
export const IconChevronRight = wrap(ChevronRight);
export const IconTrendUp = wrap(TrendingUp);
export const IconTrendDown = wrap(TrendingDown);
export const IconTrendFlat = wrap(Minus);

/** Ҳолат. */
export const IconInfo = wrap(Info);
export const IconWarning = wrap(AlertTriangle);
export const IconError = wrap(CircleAlert);
export const IconSuccess = wrap(CircleCheck);
export const IconClock = wrap(Clock);
export const IconCalendar = wrap(Calendar);
export const IconOffline = wrap(WifiOff);
export const IconActivity = wrap(Activity);

/** Домени сохтмон. */
export const IconSite = wrap(Construction);
export const IconHammer = wrap(Hammer);
export const IconInspection = wrap(ClipboardCheck);
export const IconDefect = wrap(Bug);
export const IconMaterial = wrap(Package);
export const IconDelivery = wrap(Truck);
export const IconStock = wrap(Boxes);
export const IconWallet = wrap(Wallet);
export const IconInvoice = wrap(Receipt);
export const IconPayment = wrap(CreditCard);
export const IconUser = wrap(UserRound);
export const IconWeather = wrap(Sun);
export const IconLayers = wrap(Layers);
export const IconGrid = wrap(Grid3x3);
export const IconChecklist = wrap(ListChecks);
export const IconLocation = wrap(MapPin);
export const IconRuler = wrap(Ruler);
export const IconDrafting = wrap(DraftingCompass);
export const IconBlocks = wrap(Blocks);
