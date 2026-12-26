import { nanoid } from 'nanoid';
import { buildSampleItems } from './sampleBoard.js';
import type { BoardBackground, BoardItem, BoardTemplateId } from './types.js';
import { generateInitialKeys } from './zIndex.js';

export interface BoardTemplateMeta {
  id: BoardTemplateId;
  name: string;
  description: string;
  defaultBackground: BoardBackground;
  swatches: string[];
}

export const BOARD_TEMPLATES: BoardTemplateMeta[] = [
  {
    id: 'blank',
    name: 'Blank board',
    description: 'Open warm dotted paper ready for your own photos and notes.',
    defaultBackground: 'dotted',
    swatches: ['#FBF8F3', '#E7DFD3'],
  },
  {
    id: 'mood-2027',
    name: 'Yearly vision board',
    description: 'Loose mix of posters, prints, Polaroids, torn notes, and doodles for 2027.',
    defaultBackground: 'dotted',
    swatches: ['#F1D2D3', '#D3E1D3', '#F8EBB8'],
  },
  {
    id: 'life-pillars',
    name: 'Life areas',
    description: 'Five calm pastel zones: Health, Craft, Travel, Rest, and Relationships.',
    defaultBackground: 'grid',
    swatches: ['#D3E1D3', '#E1D7EE', '#F8EBB8', '#F1D2D3'],
  },
  {
    id: 'quarterly-grid',
    name: 'Quarterly plan',
    description: 'Q1–Q4 2027 date stamps with editable pastel goal notes for each season.',
    defaultBackground: 'plain',
    swatches: ['#DAE5EC', '#F1D2D3', '#F8EBB8', '#D3E1D3'],
  },
];

export function buildTemplateItems(
  templateId: BoardTemplateId,
  boardId: string,
  ownerId: string,
): BoardItem[] {
  if (templateId === 'mood-2027') {
    return buildSampleItems(boardId, ownerId);
  }

  const now = Date.now();
  if (templateId === 'blank') {
    return [];
  }

  if (templateId === 'life-pillars') {
    const keys = generateInitialKeys(10);
    return [
      {
        id: nanoid(12),
        boardId,
        type: 'title_cutout',
        x: 195,
        y: 36,
        width: 720,
        height: 76,
        rotation: -0.8,
        zIndex: keys[0],
        version: 1,
        updatedBy: ownerId,
        updatedAt: now,
        deletedAt: null,
        isSample: true,
        props: { text: 'Vision board 2027', seed: 2027 },
      },
      {
        id: nanoid(12),
        boardId,
        type: 'note',
        x: 90,
        y: 165,
        width: 260,
        height: 175,
        rotation: -1.8,
        zIndex: keys[1],
        version: 1,
        updatedBy: ownerId,
        updatedAt: now,
        deletedAt: null,
        isSample: true,
        props: {
          text: 'Health & Energy\n• move every morning\n• cook warm meals',
          color: 'sage',
          tearSeed: 1201,
          tearStyle: 'soft',
          tape: 'top',
          tapeColor: 'cream',
          fastener: 'pin',
          font: 'hand',
          fontSize: 25,
          align: 'left',
        },
      },
      {
        id: nanoid(12),
        boardId,
        type: 'note',
        x: 590,
        y: 165,
        width: 260,
        height: 175,
        rotation: 1.9,
        zIndex: keys[2],
        version: 1,
        updatedBy: ownerId,
        updatedAt: now,
        deletedAt: null,
        isSample: true,
        props: {
          text: 'Craft & Career\n• ship one proud project\n• learn in public',
          color: 'lavender',
          tearSeed: 1202,
          tearStyle: 'rough',
          tape: 'top',
          tapeColor: 'butter',
          fastener: 'tape',
          font: 'hand',
          fontSize: 25,
          align: 'left',
        },
      },
      {
        id: nanoid(12),
        boardId,
        type: 'note',
        x: 90,
        y: 430,
        width: 260,
        height: 175,
        rotation: 1.4,
        zIndex: keys[3],
        version: 1,
        updatedBy: ownerId,
        updatedAt: now,
        deletedAt: null,
        isSample: true,
        props: {
          text: 'Travel & Play\n• see the sea\n• weekend train trips',
          color: 'butter',
          tearSeed: 1203,
          tearStyle: 'soft',
          tape: 'top',
          tapeColor: 'sage',
          fastener: 'clip',
          font: 'hand',
          fontSize: 25,
          align: 'left',
        },
      },
      {
        id: nanoid(12),
        boardId,
        type: 'note',
        x: 590,
        y: 430,
        width: 260,
        height: 175,
        rotation: -1.6,
        zIndex: keys[4],
        version: 1,
        updatedBy: ownerId,
        updatedAt: now,
        deletedAt: null,
        isSample: true,
        props: {
          text: 'Rest & Home\n• cozy reading corner\n• slow Sundays',
          color: 'blush',
          tags: ['rest'],
          tearSeed: 1204,
          tearStyle: 'soft',
          tape: 'corners',
          tapeColor: 'cream',
          fastener: 'tape',
          font: 'hand',
          fontSize: 25,
          align: 'left',
        },
      },
      {
        id: nanoid(12),
        boardId,
        type: 'note',
        x: 340,
        y: 475,
        width: 230,
        height: 155,
        rotation: 0.9,
        zIndex: keys[5],
        version: 1,
        updatedBy: ownerId,
        updatedAt: now,
        deletedAt: null,
        isSample: true,
        props: {
          text: 'Relationships\n• long dinners\n• check in weekly',
          color: 'mist',
          tags: ['people'],
          tearSeed: 1205,
          tearStyle: 'soft',
          tape: 'top',
          tapeColor: 'blush',
          fastener: 'pin',
          font: 'hand',
          fontSize: 24,
          align: 'left',
        },
      },
      {
        id: nanoid(12),
        boardId,
        type: 'stamp',
        x: 410,
        y: 268,
        width: 126,
        height: 44,
        rotation: -4,
        zIndex: keys[6],
        version: 1,
        updatedBy: ownerId,
        updatedAt: now,
        deletedAt: null,
        isSample: true,
        props: {
          kind: 'date',
          text: 'LIFE AREAS',
          inkColor: '#9E5861',
          shape: 'rect',
          seed: 71,
        },
      },
    ];
  }

  // quarterly-grid
  const keys = generateInitialKeys(12);
  const quarters: Array<{
    x: number;
    y: number;
    stamp: string;
    prompt: string;
    color: 'mist' | 'blush' | 'butter' | 'sage';
    ink: string;
    rot: number;
  }> = [
    { x: 100, y: 155, stamp: 'Q1 2027', prompt: 'Fresh starts &\nquiet routines…', color: 'mist', ink: '#506D80', rot: -1.5 },
    { x: 520, y: 155, stamp: 'Q2 2027', prompt: 'Momentum &\ncreative experiments…', color: 'blush', ink: '#9E5861', rot: 1.4 },
    { x: 100, y: 405, stamp: 'Q3 2027', prompt: 'Sunlit adventures &\nopen air…', color: 'butter', ink: '#8B7020', rot: 1.2 },
    { x: 520, y: 405, stamp: 'Q4 2027', prompt: 'Reflect, harvest &\ncelebrate…', color: 'sage', ink: '#4D6B52', rot: -1.3 },
  ];

  const items: BoardItem[] = [
    {
      id: nanoid(12),
      boardId,
      type: 'title_cutout',
      x: 115,
      y: 36,
      width: 720,
      height: 76,
      rotation: -0.6,
      zIndex: keys[0],
      version: 1,
      updatedBy: ownerId,
      updatedAt: now,
      deletedAt: null,
      isSample: true,
      props: { text: 'Vision board 2027', seed: 2027 },
    },
  ];

  quarters.forEach((q, idx) => {
    items.push({
      id: nanoid(12),
      boardId,
      type: 'note',
      x: q.x,
      y: q.y + 38,
      width: 280,
      height: 155,
      rotation: q.rot,
      zIndex: keys[idx * 2 + 1],
      version: 1,
      updatedBy: ownerId,
      updatedAt: now,
      deletedAt: null,
      isSample: true,
      props: {
        text: q.prompt,
        color: q.color,
        tearSeed: 3300 + idx,
        tearStyle: 'soft',
        tape: 'top',
        tapeColor: 'cream',
        fastener: 'tape',
        font: 'hand',
        fontSize: 25,
        align: 'center',
      },
    });
    items.push({
      id: nanoid(12),
      boardId,
      type: 'stamp',
      x: q.x + 12,
      y: q.y,
      width: 116,
      height: 38,
      rotation: -q.rot * 2,
      zIndex: keys[idx * 2 + 2],
      version: 1,
      updatedBy: ownerId,
      updatedAt: now,
      deletedAt: null,
      isSample: true,
      props: {
        kind: 'date',
        text: q.stamp,
        inkColor: q.ink,
        shape: 'rect',
        seed: 90 + idx,
      },
    });
  });

  return items;
}
