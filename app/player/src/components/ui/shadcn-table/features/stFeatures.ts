import {
  createCoreRowModel,
  createExpandedRowModel,
  createFacetedMinMaxValues,
  createFacetedRowModel,
  createFacetedUniqueValues,
  createFilteredRowModel,
  createGroupedRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  metaHelper,
  stockFeatures,
  tableFeatures,
  type TableFeatures,
} from '@tanstack/react-table';
import { type RankingInfo } from '@tanstack/match-sorter-utils';
import { stCellActionsFeature } from '#/components/ui/shadcn-table/features/stCellActionsFeature.ts';
import { stColumnDraggingFeature } from '#/components/ui/shadcn-table/features/stColumnDraggingFeature.ts';
import { stConfigFeature } from '#/components/ui/shadcn-table/features/stConfigFeature.ts';
import { stDensityFeature } from '#/components/ui/shadcn-table/features/stDensityFeature.ts';
import { stEditingFeature } from '#/components/ui/shadcn-table/features/stEditingFeature.ts';
import { stFilterChipsFeature } from '#/components/ui/shadcn-table/features/stFilterChipsFeature.ts';
import { stFilterModesFeature } from '#/components/ui/shadcn-table/features/stFilterModesFeature.ts';
import { stFullScreenFeature } from '#/components/ui/shadcn-table/features/stFullScreenFeature.ts';
import { stLoadingFeature } from '#/components/ui/shadcn-table/features/stLoadingFeature.ts';
import { stRefsFeature } from '#/components/ui/shadcn-table/features/stRefsFeature.ts';
import { stRowDraggingFeature } from '#/components/ui/shadcn-table/features/stRowDraggingFeature.ts';
import { stToolbarsFeature } from '#/components/ui/shadcn-table/features/stToolbarsFeature.ts';
import { stViewSettingsFeature } from '#/components/ui/shadcn-table/features/stViewSettingsFeature.ts';
import { ST_AggregationFns } from '#/components/ui/shadcn-table/shared/fns/aggregationFns.ts';
import { ST_FilterFns } from '#/components/ui/shadcn-table/shared/fns/filterFns.ts';
import { ST_SortFns } from '#/components/ui/shadcn-table/shared/fns/sortFns.ts';

// The registry slots are typed as open records, not as the built-in keys: the
// table a call builds registers its own `filterFns`, `sortFns` and
// `aggregationFns` on top of these (hooks/createSTTableHook.ts), so any name is a
// valid `filterFn`, `sortFn`, `aggregationFn` or `globalFilterFn` for core.
const filterFns: NonNullable<TableFeatures['filterFns']> = ST_FilterFns;
const sortFns: NonNullable<TableFeatures['sortFns']> = ST_SortFns;
const aggregationFns: NonNullable<TableFeatures['aggregationFns']> =
  ST_AggregationFns;

// Row models are gated at runtime by the `manual*` options, so a table that
// does not use a feature runs its model as an identity pass.
export const stFeatures = tableFeatures({
  ...stockFeatures,
  stCellActionsFeature,
  stColumnDraggingFeature,
  stConfigFeature,
  stDensityFeature,
  stEditingFeature,
  stFilterChipsFeature,
  stFilterModesFeature,
  stFullScreenFeature,
  stLoadingFeature,
  stRefsFeature,
  stRowDraggingFeature,
  stToolbarsFeature,
  stViewSettingsFeature,
  coreRowModel: createCoreRowModel(),
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  expandedRowModel: createExpandedRowModel(),
  groupedRowModel: createGroupedRowModel(),
  facetedRowModel: createFacetedRowModel(),
  facetedUniqueValues: createFacetedUniqueValues(),
  facetedMinMaxValues: createFacetedMinMaxValues(),
  filterFns,
  sortFns,
  aggregationFns,
  filterMeta: metaHelper<RankingInfo>(),
});

export type ST_Features = typeof stFeatures;
