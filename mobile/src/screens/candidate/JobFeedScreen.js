import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Appbar,
  Badge,
  Chip,
  IconButton,
  Menu,
  Searchbar,
  Text,
} from 'react-native-paper';
import { FilterModal } from '../../components/candidate/FilterModal';
import { ComparisonTray } from '../../components/common/ComparisonTray';
import { EmptyStateView } from '../../components/common/EmptyStateView';
import { JobCard } from '../../components/common/JobCard';
import { NotificationBell } from '../../components/common/NotificationBell';
import { SkeletonList } from '../../components/common/SkeletonList';
import { useAuth } from '../../context/AuthContext';
import { useCompare } from '../../context/CompareContext';
import { useResponsive } from '../../hooks/useResponsive';
import { extractApiError } from '../../services/apiClient';
import { jobService } from '../../services/jobService';
import { COLORS, formatVnd } from '../../theme/theme';

const SORT_OPTIONS = [
  { key: '-created_at', label: 'Mới nhất' },
  { key: '-salary_max', label: 'Lương cao → thấp' },
  { key: 'salary_min', label: 'Lương thấp → cao' },
  { key: 'created_at', label: 'Cũ nhất' },
];

/**
 * SCR-C01: JobFeedScreen (Tab 1: Việc làm – Wireframe Spec 1.3B)
 * Searchbar, IconButton (FilterModal), Menu (Sort), active filter Chips,
 * FlatList with JobCard (Checkbox compare), 5-card SkeletonList, max 20/page infinite scroll,
 * Animated ComparisonTray sliding up from bottom.
 */
export function JobFeedScreen({ navigation }) {
  const { showSnackbar } = useAuth();
  const { isSelectedForCompare, toggleJobForCompare, selectedJobs } = useCompare();
  const { jobColumns, horizontalPadding, centeredContentStyle } = useResponsive();

  const [jobs, setJobs] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [categories, setCategories] = useState([]);
  const [locations, setLocations] = useState([]);

  const [searchText, setSearchText] = useState('');
  const [ordering, setOrdering] = useState('-created_at');
  const [sortMenuVisible, setSortMenuVisible] = useState(false);
  const [filterVisible, setFilterVisible] = useState(false);
  const [filters, setFilters] = useState({
    category: null,
    location: null,
    salary_min: '',
    salary_max: '',
    company: '',
  });

  useEffect(() => {
    Promise.all([jobService.getCategories(), jobService.getLocations()])
      .then(([cats, locs]) => {
        setCategories(cats || []);
        setLocations(locs || []);
      })
      .catch(() => {});
  }, []);

  const fetchJobs = useCallback(
    async (targetPage = 1, append = false, overrideFilters = null, overrideSearch = null, overrideOrdering = null) => {
      const f = overrideFilters || filters;
      const q = overrideSearch !== null ? overrideSearch : searchText;
      const ord = overrideOrdering || ordering;

      if (append) {
        setLoadingMore(true);
      } else if (targetPage === 1 && !refreshing) {
        setLoading(true);
      }

      try {
        const params = {
          page: targetPage,
          page_size: 20, // BR-29: max 20/page
          ordering: ord,
        };
        if (q.trim()) params.keyword = q.trim();
        if (f.category) params.category = f.category;
        if (f.location) params.location = f.location;
        if (f.salary_min) params.min_salary = f.salary_min;
        if (f.salary_max) params.max_salary = f.salary_max;
        if (f.company) params.company = f.company;

        const data = await jobService.listJobs(params);
        const results = data.results || [];
        setJobs((prev) => (append ? [...prev, ...results] : results));
        setTotalCount(data.count || results.length);
        setPage(targetPage);
        setHasNext(Boolean(data.next));
      } catch (err) {
        showSnackbar(extractApiError(err, 'Không thể tải danh sách việc làm.'), true);
      } finally {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [filters, searchText, ordering, refreshing, showSnackbar]
  );

  useEffect(() => {
    fetchJobs(1, false);
  }, []);

  const handleApplyFilters = (nextFilters) => {
    setFilters(nextFilters);
    setFilterVisible(false);
    fetchJobs(1, false, nextFilters, searchText, ordering);
  };

  const handleSelectOrdering = (nextOrd) => {
    setSortMenuVisible(false);
    setOrdering(nextOrd);
    fetchJobs(1, false, filters, searchText, nextOrd);
  };

  const removeSingleFilter = (key) => {
    const next = { ...filters, [key]: key === 'category' || key === 'location' ? null : '' };
    setFilters(next);
    fetchJobs(1, false, next, searchText, ordering);
  };

  const activeFilterCount = [
    filters.category,
    filters.location,
    filters.salary_min,
    filters.salary_max,
    filters.company,
  ].filter(Boolean).length;

  const selectedCategoryObj = categories.find((c) => c.id === filters.category);
  const selectedLocationObj = locations.find((l) => l.id === filters.location);
  const currentSortLabel = SORT_OPTIONS.find((s) => s.key === ordering)?.label || 'Sắp xếp';

  const handleEndReached = () => {
    if (!loading && !loadingMore && hasNext) {
      fetchJobs(page + 1, true);
    }
  };

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.Content
          title="Việc làm trực tuyến"
          subtitle={`${totalCount} vị trí đang tuyển`}
          titleStyle={styles.appbarTitle}
          subtitleStyle={styles.appbarSub}
        />
        <NotificationBell navigation={navigation} />
        <Menu
          visible={sortMenuVisible}
          onDismiss={() => setSortMenuVisible(false)}
          anchor={
            <Appbar.Action icon="sort" color="#FFFFFF" onPress={() => setSortMenuVisible(true)} />
          }
        >
          {SORT_OPTIONS.map((opt) => (
            <Menu.Item
              key={opt.key}
              title={opt.label}
              leadingIcon={ordering === opt.key ? 'check' : undefined}
              onPress={() => handleSelectOrdering(opt.key)}
            />
          ))}
        </Menu>
      </Appbar.Header>

      {/* Searchbar + Filter IconButton */}
      <View style={[styles.searchPanel, centeredContentStyle, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.searchRow}>
          <Searchbar
            placeholder="Tìm vị trí, kỹ năng, công ty..."
            value={searchText}
            onChangeText={setSearchText}
            onSubmitEditing={() => fetchJobs(1, false, filters, searchText, ordering)}
            onClearIconPress={() => {
              setSearchText('');
              fetchJobs(1, false, filters, '', ordering);
            }}
            style={styles.searchbar}
            inputStyle={styles.searchInput}
          />
          <View style={styles.filterBtnWrap}>
            <IconButton
              icon="tune-variant"
              mode="contained"
              containerColor={activeFilterCount > 0 ? COLORS.primary : COLORS.surface}
              iconColor={activeFilterCount > 0 ? '#FFFFFF' : COLORS.primary}
              size={24}
              onPress={() => setFilterVisible(true)}
              style={styles.filterBtn}
            />
            {activeFilterCount > 0 && (
              <Badge size={18} style={styles.filterBadge}>
                {activeFilterCount}
              </Badge>
            )}
          </View>
        </View>

        {/* Active Filter & Sort Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsScroll}
        >
          <Chip
            compact
            icon="sort"
            onPress={() => setSortMenuVisible(true)}
            style={styles.sortChip}
            textStyle={styles.sortChipText}
          >
            {currentSortLabel}
          </Chip>

          {selectedCategoryObj && (
            <Chip
              compact
              onClose={() => removeSingleFilter('category')}
              style={styles.activeChip}
              textStyle={styles.activeChipText}
            >
              Ngành: {selectedCategoryObj.name}
            </Chip>
          )}
          {selectedLocationObj && (
            <Chip
              compact
              onClose={() => removeSingleFilter('location')}
              style={styles.activeChip}
              textStyle={styles.activeChipText}
            >
              Địa điểm: {selectedLocationObj.name}
            </Chip>
          )}
          {filters.salary_min ? (
            <Chip
              compact
              onClose={() => removeSingleFilter('salary_min')}
              style={styles.activeChip}
              textStyle={styles.activeChipText}
            >
              Từ {formatVnd(filters.salary_min)}
            </Chip>
          ) : null}
          {filters.salary_max ? (
            <Chip
              compact
              onClose={() => removeSingleFilter('salary_max')}
              style={styles.activeChip}
              textStyle={styles.activeChipText}
            >
              Đến {formatVnd(filters.salary_max)}
            </Chip>
          ) : null}
          {filters.company ? (
            <Chip
              compact
              onClose={() => removeSingleFilter('company')}
              style={styles.activeChip}
              textStyle={styles.activeChipText}
            >
              Công ty: {filters.company}
            </Chip>
          ) : null}
        </ScrollView>
      </View>

      {/* Job Feed List */}
      <View style={[styles.listWrap, centeredContentStyle]}>
        {loading ? (
          <SkeletonList count={5} />
        ) : (
          <FlatList
            key={`jobs-cols-${jobColumns}`}
            data={jobs}
            numColumns={jobColumns}
            keyExtractor={(item) => String(item.id)}
            columnWrapperStyle={jobColumns > 1 ? styles.columnWrap : undefined}
            contentContainerStyle={{
              paddingHorizontal: horizontalPadding,
              paddingTop: 6,
              paddingBottom: selectedJobs.length > 0 ? 96 : 24,
            }}
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchJobs(1, false);
            }}
            onEndReached={handleEndReached}
            onEndReachedThreshold={0.4}
            renderItem={({ item }) => (
              <View style={jobColumns > 1 ? styles.gridItem : undefined}>
                <JobCard
                  job={item}
                  roleMode="candidate"
                  isCompared={isSelectedForCompare(item.id)}
                  onToggleCompare={toggleJobForCompare}
                  onPress={() => navigation.navigate('JobDetail', { jobId: item.id })}
                />
              </View>
            )}
            ListEmptyComponent={
              <EmptyStateView
                icon="briefcase-search-outline"
                title="Không tìm thấy tin tuyển dụng phù hợp"
                subtitle="Thử thay đổi từ khóa hoặc đặt lại bộ lọc để xem thêm cơ hội việc làm."
                actionLabel={activeFilterCount > 0 || searchText ? 'Đặt lại bộ lọc' : undefined}
                onAction={
                  activeFilterCount > 0 || searchText
                    ? () => {
                        const empty = { category: null, location: null, salary_min: '', salary_max: '', company: '' };
                        setSearchText('');
                        setFilters(empty);
                        fetchJobs(1, false, empty, '', ordering);
                      }
                    : undefined
                }
              />
            }
            ListFooterComponent={
              loadingMore ? (
                <View style={styles.footerLoader}>
                  <ActivityIndicator size="small" color={COLORS.primary} />
                  <Text variant="labelSmall" style={{ color: COLORS.inkMuted, marginLeft: 8 }}>
                    Đang tải thêm (tối đa 20 tin/trang)...
                  </Text>
                </View>
              ) : null
            }
          />
        )}
      </View>

      {/* Slide-up Comparison Tray -> Navigates to Tab 2: CompareTab */}
      <ComparisonTray onOpenCompare={() => navigation.navigate('CompareTab')} />

      {/* SCR-C02: FilterModal */}
      <FilterModal
        visible={filterVisible}
        categories={categories}
        locations={locations}
        initialFilters={filters}
        onDismiss={() => setFilterVisible(false)}
        onApply={handleApplyFilters}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  appbar: { backgroundColor: COLORS.primary },
  appbarTitle: { color: '#FFFFFF', fontWeight: '700' },
  appbarSub: { color: '#BBDEFB' },
  searchPanel: {
    paddingTop: 10,
    paddingBottom: 6,
    backgroundColor: COLORS.background,
  },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchbar: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    elevation: 1,
    height: 46,
  },
  searchInput: { minHeight: 0, fontSize: 14 },
  filterBtnWrap: { position: 'relative' },
  filterBtn: { margin: 0, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border },
  filterBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: COLORS.featured,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  chipsScroll: { gap: 6, paddingTop: 8, paddingBottom: 4 },
  sortChip: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  sortChipText: { color: COLORS.inkBody, fontSize: 12 },
  activeChip: { backgroundColor: COLORS.primarySoft },
  activeChipText: { color: COLORS.primaryDark, fontSize: 12, fontWeight: '600' },
  listWrap: { flex: 1 },
  columnWrap: { gap: 12 },
  gridItem: { flex: 1 },
  footerLoader: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
  },
});
