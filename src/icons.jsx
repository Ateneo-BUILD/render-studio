/**
 * Icon set for Render Studio: Phosphor icons behind the lucide names the code
 * already uses. Change the look of every icon here (weight, default size).
 */
import { forwardRef } from 'react';
import * as P from '@phosphor-icons/react';

const make = (Comp, defaultWeight = 'regular') => {
  const Icon = forwardRef(({ strokeWidth, size = 24, weight, absoluteStrokeWidth, ...rest }, ref) => (
    <Comp ref={ref} size={size} weight={weight || defaultWeight} {...rest} />
  ));
  Icon.displayName = Comp.displayName || 'Icon';
  return Icon;
};

export const AlertCircle    = make(P.WarningCircle);
export const AlertTriangle  = make(P.Warning);
export const AlignCenter    = make(P.TextAlignCenter);
export const AlignLeft      = make(P.TextAlignLeft);
export const AlignRight     = make(P.TextAlignRight);
export const BarChart2      = make(P.ChartBar);
export const Bold           = make(P.TextB);
export const BookOpen       = make(P.BookOpenText);
export const Check          = make(P.Check, 'bold');
export const CheckCircle    = make(P.CheckCircle);
export const ChevronDown    = make(P.CaretDown, 'bold');
export const ChevronRight   = make(P.CaretRight, 'bold');
export const ChevronUp      = make(P.CaretUp, 'bold');
export const Circle         = make(P.Circle);
export const Clapperboard   = make(P.FilmSlate);
export const Clipboard      = make(P.Clipboard);
export const Clock          = make(P.Clock);
export const Copy           = make(P.Copy);
export const CornerDownLeft = make(P.ArrowElbowDownLeft, 'bold');
export const Database       = make(P.Database);
export const Diamond        = make(P.Diamond);
export const Download       = make(P.DownloadSimple);
export const ExternalLink   = make(P.ArrowSquareOut);
export const Eye            = make(P.Eye);
export const EyeOff         = make(P.EyeSlash);
export const File           = make(P.File);
export const FileInput      = make(P.FileArrowUp);
export const FileText       = make(P.FileText);
export const Film           = make(P.FilmStrip);
export const Folder         = make(P.Folder);
export const FolderOpen     = make(P.FolderOpen);
export const GitBranch      = make(P.FlowArrow);
export const Globe          = make(P.GlobeHemisphereEast);
export const Grid3x3        = make(P.GridNine);
export const HelpCircle     = make(P.Question);
export const Home           = make(P.House);
export const Image          = make(P.Image);
export const ImageIcon      = Image;
export const ImageDown      = make(P.ImageSquare);
export const ImageOff       = make(P.ImageBroken);
export const Italic         = make(P.TextItalic);
export const Layers         = make(P.Stack);
export const LayoutDashboard = make(P.SquaresFour);
export const LayoutGrid     = make(P.GridFour);
export const Link           = make(P.LinkSimple);
export const Loader         = make(P.CircleNotch, 'bold');
export const Loader2        = Loader;
export const Lock           = make(P.Lock);
export const LogOut         = make(P.SignOut);
export const Map            = make(P.MapTrifold);
export const Minus          = make(P.Minus, 'bold');
export const Moon           = make(P.Moon);
export const Network        = make(P.TreeStructure);
export const Paintbrush     = make(P.PaintBrush);
export const Palette        = make(P.Palette);
export const Pause          = make(P.Pause, 'fill');
export const Pencil         = make(P.PencilSimple);
export const Plane          = make(P.AirplaneTilt);
export const Play           = make(P.Play, 'fill');
export const Plug           = make(P.Plug);
export const Plus           = make(P.Plus, 'bold');
export const Presentation   = make(P.PresentationChart);
export const QrCode         = make(P.QrCode);
export const Redo2          = make(P.ArrowUUpRight);
export const RefreshCcw     = make(P.ArrowCounterClockwise);
export const RefreshCw      = make(P.ArrowsClockwise);
export const Rocket         = make(P.RocketLaunch);
export const RotateCcw      = make(P.ArrowCounterClockwise);
export const Save           = make(P.FloppyDisk);
export const Search         = make(P.MagnifyingGlass);
export const Share2         = make(P.ShareNetwork);
export const Sheet          = make(P.Table);
export const SkipBack       = make(P.SkipBack, 'fill');
export const Sparkles       = make(P.Sparkle);
export const Square         = make(P.Square);
export const Sun            = make(P.Sun);
export const Tag            = make(P.Tag);
export const Trash2         = make(P.Trash);
export const TrendingUp     = make(P.TrendUp);
export const Triangle       = make(P.Triangle);
export const Truck          = make(P.Truck);
export const Type           = make(P.TextT);
export const Undo2          = make(P.ArrowUUpLeft);
export const Unlock         = make(P.LockOpen);
export const Upload         = make(P.UploadSimple);
export const User           = make(P.UserCircle);
export const Video          = make(P.VideoCamera);
export const Wind           = make(P.Wind);
export const X              = make(P.X, 'bold');

// Story mode
export const Flag           = make(P.FlagBanner);
export const Images         = make(P.Images);
export const Volume2        = make(P.SpeakerHigh);
export const ListChecks     = make(P.ListChecks);
export const History        = make(P.ClockCounterClockwise);
export const BookStory      = make(P.FilmStrip);
