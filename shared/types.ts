import { z } from 'zod';

export type NoteColor = 'blush' | 'lavender' | 'butter' | 'sage' | 'cream' | 'mist';
export type ImageFrameStyle = 'poster' | 'print' | 'polaroid';
export type TapeStyle = 'none' | 'top' | 'corners' | 'sides';
export type DoodleKind = 'heart' | 'star' | 'arrow' | 'sparkle' | 'underline' | 'freeform';
export type TextFont = 'sans' | 'hand' | 'serif';
export type TextAlign = 'left' | 'center' | 'right';
export type ItemType = 'image' | 'note' | 'text' | 'doodle' | 'title_cutout';
export type BoardRole = 'owner' | 'editor';

export interface ImageItemProps {
  src: string;
  assetId?: string;
  externalUrl?: string;
  frameStyle: ImageFrameStyle;
  caption: string;
  captionFont: 'hand' | 'sans';
  tape: TapeStyle;
  tapeColor: NoteColor;
  alt: string;
  naturalWidth: number;
  naturalHeight: number;
  isCrossOrigin?: boolean;
}

export interface NoteItemProps {
  text: string;
  color: NoteColor;
  tearSeed: number;
  tearStyle: 'clean' | 'soft' | 'rough';
  tape: TapeStyle;
  tapeColor: NoteColor;
  font: 'hand' | 'sans';
  fontSize: number;
  align: TextAlign;
}

export interface TextItemProps {
  text: string;
  font: TextFont;
  fontSize: number;
  color: string;
  weight: 'normal' | 'medium' | 'bold';
  align: TextAlign;
  highlightBg?: NoteColor | 'none';
}

export interface DoodleItemProps {
  kind: DoodleKind;
  points?: Array<[number, number]>;
  strokeColor: string;
  strokeWidth: number;
  fillColor?: string;
  seed: number;
  flipX?: boolean;
}

export interface TitleCutoutProps {
  text: string;
  seed: number;
}

export type BoardItemProps =
  | ImageItemProps
  | NoteItemProps
  | TextItemProps
  | DoodleItemProps
  | TitleCutoutProps;

export interface BoardItemBase {
  id: string;
  boardId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  zIndex: string;
  version: number;
  updatedBy: string;
  updatedAt: number;
  deletedAt: number | null;
  isSample?: boolean;
}

export type BoardItem =
  | (BoardItemBase & { type: 'image'; props: ImageItemProps })
  | (BoardItemBase & { type: 'note'; props: NoteItemProps })
  | (BoardItemBase & { type: 'text'; props: TextItemProps })
  | (BoardItemBase & { type: 'doodle'; props: DoodleItemProps })
  | (BoardItemBase & { type: 'title_cutout'; props: TitleCutoutProps });

export interface UserSummary {
  id: string;
  email: string;
  displayName: string;
  avatarColor: string;
  createdAt: number;
}

export interface BoardSummary {
  id: string;
  ownerId: string;
  title: string;
  backgroundStyle: 'dotted' | 'plain';
  role: BoardRole;
  memberCount: number;
  itemCount: number;
  lastSeq: number;
  createdAt: number;
  updatedAt: number;
}

export interface BoardMember {
  boardId: string;
  userId: string;
  email: string;
  displayName: string;
  avatarColor: string;
  role: BoardRole;
  createdAt: number;
}

export interface BoardInvite {
  id: string;
  boardId: string;
  invitedEmail: string;
  role: 'editor';
  status: 'pending' | 'accepted' | 'revoked';
  expiresAt: number;
  createdAt: number;
  shareToken?: string;
}

export interface CollaboratorPresence {
  clientId: string;
  userId: string;
  displayName: string;
  avatarColor: string;
  cursor?: { x: number; y: number } | null;
  activeItemId?: string | null;
  activeMode?: 'dragging' | 'editing' | null;
  lastSeen: number;
}

export type LinkPreviewErrorCode =
  | 'INVALID_URL'
  | 'BLOCKED_HOST'
  | 'UNREACHABLE'
  | 'TIMEOUT'
  | 'NOT_AN_IMAGE'
  | 'HOTLINK_FORBIDDEN'
  | 'TOO_LARGE'
  | 'UNSUPPORTED_FORMAT';

export interface LinkPreviewSuccess {
  ok: true;
  url: string;
  mimeType: string;
  byteSize: number;
  dataUrl: string;
  width?: number;
  height?: number;
}

export interface LinkPreviewFailure {
  ok: false;
  code: LinkPreviewErrorCode;
  message: string;
}

export type LinkPreviewResult = LinkPreviewSuccess | LinkPreviewFailure;

/* Zod Schemas */

export const noteColorSchema = z.enum(['blush', 'lavender', 'butter', 'sage', 'cream', 'mist']);
export const tapeStyleSchema = z.enum(['none', 'top', 'corners', 'sides']);
export const textAlignSchema = z.enum(['left', 'center', 'right']);

const imagePropsSchema = z.object({
  src: z.string().min(1).max(2048),
  assetId: z.string().max(128).optional(),
  externalUrl: z.string().max(2048).optional(),
  frameStyle: z.enum(['poster', 'print', 'polaroid']),
  caption: z.string().max(240),
  captionFont: z.enum(['hand', 'sans']),
  tape: tapeStyleSchema,
  tapeColor: noteColorSchema,
  alt: z.string().max(300),
  naturalWidth: z.number().finite().positive().max(20000),
  naturalHeight: z.number().finite().positive().max(20000),
  isCrossOrigin: z.boolean().optional(),
});

const notePropsSchema = z.object({
  text: z.string().max(2000),
  color: noteColorSchema,
  tearSeed: z.number().int(),
  tearStyle: z.enum(['clean', 'soft', 'rough']),
  tape: tapeStyleSchema,
  tapeColor: noteColorSchema,
  font: z.enum(['hand', 'sans']),
  fontSize: z.number().finite().min(12).max(64),
  align: textAlignSchema,
});

const textPropsSchema = z.object({
  text: z.string().max(1000),
  font: z.enum(['sans', 'hand', 'serif']),
  fontSize: z.number().finite().min(12).max(120),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  weight: z.enum(['normal', 'medium', 'bold']),
  align: textAlignSchema,
  highlightBg: z.union([noteColorSchema, z.literal('none')]).optional(),
});

const doodlePointSchema = z.tuple([
  z.number().finite().min(-1000).max(2000),
  z.number().finite().min(-1000).max(2000),
]);

const doodlePropsSchema = z.object({
  kind: z.enum(['heart', 'star', 'arrow', 'sparkle', 'underline', 'freeform']),
  points: z.array(doodlePointSchema).max(2000).optional(),
  strokeColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  strokeWidth: z.number().finite().min(1).max(24),
  fillColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  seed: z.number().int(),
  flipX: z.boolean().optional(),
});

const titleCutoutPropsSchema = z.object({
  text: z.string().min(1).max(60),
  seed: z.number().int(),
});

export function validateItemProps(type: ItemType, props: unknown): BoardItemProps {
  switch (type) {
    case 'image':
      return imagePropsSchema.parse(props);
    case 'note':
      return notePropsSchema.parse(props);
    case 'text':
      return textPropsSchema.parse(props);
    case 'doodle':
      return doodlePropsSchema.parse(props);
    case 'title_cutout':
      return titleCutoutPropsSchema.parse(props);
  }
}

export const itemPatchSchema = z.object({
  x: z.number().finite().min(-20000).max(20000).optional(),
  y: z.number().finite().min(-20000).max(20000).optional(),
  width: z.number().finite().min(20).max(4000).optional(),
  height: z.number().finite().min(20).max(4000).optional(),
  rotation: z.number().finite().min(-3600).max(3600).optional(),
  zIndex: z.string().min(1).max(128).optional(),
  props: z.record(z.string(), z.unknown()).optional(),
  deletedAt: z.number().finite().nullable().optional(),
});

export type ItemPatch = z.infer<typeof itemPatchSchema>;

export const createItemInputSchema = z.object({
  id: z.string().min(4).max(64).optional(),
  type: z.enum(['image', 'note', 'text', 'doodle', 'title_cutout']),
  x: z.number().finite().min(-20000).max(20000),
  y: z.number().finite().min(-20000).max(20000),
  width: z.number().finite().min(20).max(4000),
  height: z.number().finite().min(20).max(4000),
  rotation: z.number().finite().min(-3600).max(3600).default(0),
  zIndex: z.string().min(1).max(128),
  props: z.record(z.string(), z.unknown()),
  isSample: z.boolean().optional(),
});

export type CreateItemInput = z.infer<typeof createItemInputSchema>;

/* WebSocket Messages */

export type WsClientMessage =
  | { type: 'cursor'; x: number | null; y: number | null }
  | { type: 'activity'; itemId: string | null; mode: 'dragging' | 'editing' | null }
  | {
      type: 'ephemeral_transform';
      itemId: string;
      x: number;
      y: number;
      width: number;
      height: number;
      rotation: number;
    }
  | { type: 'op_create'; reqId: string; item: CreateItemInput }
  | { type: 'op_update'; reqId: string; itemId: string; patch: ItemPatch; baseVersion?: number }
  | { type: 'op_delete'; reqId: string; itemId: string }
  | { type: 'op_restore'; reqId: string; itemId: string }
  | { type: 'board_meta'; reqId: string; title?: string; backgroundStyle?: 'dotted' | 'plain' }
  | { type: 'ping' };

export type WsServerMessage =
  | {
      type: 'hello';
      boardId: string;
      selfClientId: string;
      seq: number;
      presence: CollaboratorPresence[];
      items: BoardItem[];
      title: string;
      backgroundStyle: 'dotted' | 'plain';
    }
  | { type: 'presence'; presence: CollaboratorPresence[] }
  | {
      type: 'cursor';
      clientId: string;
      userId: string;
      displayName: string;
      avatarColor: string;
      x: number | null;
      y: number | null;
    }
  | {
      type: 'activity';
      clientId: string;
      userId: string;
      itemId: string | null;
      mode: 'dragging' | 'editing' | null;
    }
  | {
      type: 'ephemeral_transform';
      clientId: string;
      itemId: string;
      x: number;
      y: number;
      width: number;
      height: number;
      rotation: number;
    }
  | { type: 'item_created'; seq: number; item: BoardItem; originClientId?: string; reqId?: string }
  | { type: 'item_updated'; seq: number; item: BoardItem; originClientId?: string; reqId?: string }
  | { type: 'item_deleted'; seq: number; itemId: string; deletedAt: number; originClientId?: string; reqId?: string }
  | { type: 'board_meta'; seq: number; title: string; backgroundStyle: 'dotted' | 'plain'; reqId?: string }
  | { type: 'samples_cleared'; seq: number; deletedIds: string[] }
  | { type: 'ack'; reqId: string; seq: number }
  | { type: 'error'; reqId?: string; code: string; message: string }
  | { type: 'revoked'; reason: string }
  | { type: 'pong' };
