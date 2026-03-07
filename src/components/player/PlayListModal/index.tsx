import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { Animated, Dimensions, FlatList, PanResponder, type PanResponderInstance, StyleSheet, TouchableOpacity, View } from 'react-native'

import BaseModal, { type ModalType as BaseModalType } from '@/components/common/Modal'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { usePlayInfo, usePlayMusicInfo } from '@/store/player/hook'
import listState from '@/store/list/state'
import { getListMusics, overwriteListMusics } from '@/core/list'
import { playListById, playList } from '@/core/player/player'
import { getList } from '@/core/player/playInfo'
import { createStyle } from '@/utils/tools'
import { scaleSizeH } from '@/utils/pixelRatio'
import { Icon } from '@/components/common/Icon'

type ListType = 'queue' | 'favorite'

export interface PlayListModalType {
  show: (type?: ListType) => void
}

type QueueItem = LX.Music.MusicInfo
type FavoriteItem = LX.Music.MusicInfo

interface DragRowProps<T> {
  index: number
  maxIndex: number
  item: T
  height: number
  onMove: (from: number, to: number) => void
  onPress: () => void
  isActive: boolean
}

const ROW_HEIGHT = scaleSizeH(52)
const PLAYBAR_OFFSET = scaleSizeH(60)
const SCREEN_HEIGHT = Dimensions.get('window').height
const MODAL_HEIGHT = SCREEN_HEIGHT * 0.75 // 使用屏幕 75% 高度

const DragRow = <T extends { musicInfo?: LX.Music.MusicInfo; name?: string; singer?: string; id: string }>({
  index,
  maxIndex,
  item,
  height,
  onMove,
  onPress,
  isActive,
}: DragRowProps<T>) => {
  const theme = useTheme()
  const translateY = useRef(new Animated.Value(0)).current
  const [dragging, setDragging] = useState(false)
  const isPressedRef = useRef(false)

  const panResponder = useRef<PanResponderInstance>(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dy) > 10,
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponderCapture: (_, gestureState) => Math.abs(gestureState.dy) > 10,
      onPanResponderGrant: () => {
        setDragging(true)
      },
      onPanResponderMove: (_, gestureState) => {
        translateY.setValue(gestureState.dy)
      },
      onPanResponderRelease: (_, gestureState) => {
        const moved = gestureState.dy
        const offset = Math.round(moved / height)
        let toIndex = index + offset
        if (toIndex < 0) toIndex = 0
        if (toIndex > maxIndex) toIndex = maxIndex
        if (toIndex !== index) onMove(index, toIndex)
        Animated.timing(translateY, {
          toValue: 0,
          duration: 120,
          useNativeDriver: true,
        }).start(() => {
          setDragging(false)
        })
      },
      onPanResponderTerminate: () => {
        Animated.timing(translateY, {
          toValue: 0,
          duration: 120,
          useNativeDriver: true,
        }).start(() => {
          setDragging(false)
        })
      },
    })
  ).current

  const musicInfo = (item as any).musicInfo ?? item

  return (
    <Animated.View
      style={[
        styles.row,
        {
          height,
          transform: [{ translateY }],
          zIndex: dragging ? 2 : 0,
          backgroundColor: isActive ? theme['c-primary-light-100-alpha-200'] : theme['c-content-background'],
        },
      ]}
      {...panResponder.panHandlers}
    >
      <TouchableOpacity 
        style={styles.rowContent} 
        activeOpacity={0.7} 
        onPress={() => {
          if (isPressedRef.current) return
          isPressedRef.current = true
          onPress()
          setTimeout(() => {
            isPressedRef.current = false
          }, 300)
        }}
      >
        <View style={styles.rowIndex}>
          <Text size={12} color={theme['c-font-label']}>{index + 1}</Text>
        </View>
        <View style={styles.rowTexts}>
          <Text numberOfLines={1}>{musicInfo.name}</Text>
          <Text numberOfLines={1} size={12} color={theme['c-font-label']}>{musicInfo.singer}</Text>
        </View>
        <View style={styles.rowHandle}>
          <Text size={16} color={theme['c-350']}>≡</Text>
        </View>
      </TouchableOpacity>
    </Animated.View>
  )
}

export default forwardRef<PlayListModalType>((props, ref) => {
  const theme = useTheme()
  const modalRef = useRef<BaseModalType>(null)
  const [visible, setVisible] = useState(false)
  const [listType, setListType] = useState<ListType>('queue')

  const playInfo = usePlayInfo()
  const playMusicInfo = usePlayMusicInfo()
  const [queueData, setQueueData] = useState<QueueItem[]>([])
  const [favoriteData, setFavoriteData] = useState<FavoriteItem[]>([])
  const [favoriteLoading, setFavoriteLoading] = useState(false)

  useEffect(() => {
    const listId = playInfo.playerListId
    if (!listId) {
      setQueueData([])
      return
    }
    const list = getList(listId)
    setQueueData(list as QueueItem[])
  }, [playInfo.playerListId])

  const isMountedRef = useRef(true)

  useEffect(() => {
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const loadFavorite = useCallback(async() => {
    setFavoriteLoading(true)
    try {
      const loveId = listState.loveList.id
      const list = await getListMusics(loveId)
      // 确保组件仍然挂载时才更新状态
      if (isMountedRef.current) {
        setFavoriteData(list)
      }
    } catch (err) {
      console.error('Load favorite list failed:', err)
      if (isMountedRef.current) {
        setFavoriteData([])
      }
    } finally {
      if (isMountedRef.current) {
        setFavoriteLoading(false)
      }
    }
  }, [])

  const handleShow = (type: ListType) => {
    setListType(type)
    if (type === 'favorite') {
      void loadFavorite()
    }
    modalRef.current?.setVisible(true)
  }

  useImperativeHandle(ref, () => ({
    show(type?: ListType) {
      // 如果没有指定类型，则根据当前播放的歌曲所在的列表自动选择
      if (type == null) {
        const listId = playInfo.playerListId
        type = listId === listState.loveList.id ? 'favorite' : 'queue'
      }
      if (visible) {
        handleShow(type)
      } else {
        setVisible(true)
        requestAnimationFrame(() => {
          handleShow(type)
        })
      }
    },
  }))

  const handleHide = () => {
    setVisible(false)
  }

  const handlePressQueueItem = (item: QueueItem, index: number) => {
    const listId = playInfo.playerListId
    if (!listId) return
    // 直接通过索引播放，避免触发 playListById 的清理逻辑导致连续切歌
    void playList(listId, index)
  }

  const handlePressFavoriteItem = useCallback((item: FavoriteItem) => {
    // 确保组件仍然挂载且不在加载状态
    if (!isMountedRef.current || favoriteLoading || !listState.loveList.id) return
    const listId = listState.loveList.id
    void playListById(listId, item.id)
  }, [favoriteLoading])

  const handleMoveQueue = (from: number, to: number) => {
    const data = queueData.slice()
    const [moved] = data.splice(from, 1)
    data.splice(to, 0, moved)
    setQueueData(data)
    const listId = playInfo.playerListId
    if (!listId) return
    void overwriteListMusics(listId, data as LX.Music.MusicInfo[])
  }

  const title = useMemo(() => {
    switch (listType) {
      case 'favorite': return '我的收藏'
      case 'queue':
      default:
        return '试听列表'
    }
  }, [listType])

  const renderQueueItem = ({ item, index }: { item: QueueItem; index: number }) => {
    const currentId = playMusicInfo.musicInfo?.id
    const id = 'progress' in item ? item.metadata.musicInfo.id : item.id
    const isActive = id === currentId
    return (
      <DragRow
        item={item}
        index={index}
        maxIndex={queueData.length - 1}
        height={ROW_HEIGHT}
        onMove={handleMoveQueue}
        onPress={() => handlePressQueueItem(item, index)}
        isActive={!!isActive}
      />
    )
  }

  const renderFavoriteItem = ({ item, index }: { item: FavoriteItem; index: number }) => {
    const currentId = playMusicInfo.musicInfo?.id
    const isActive = item.id === currentId
    return (
      <View style={[styles.row, { height: ROW_HEIGHT, backgroundColor: isActive ? theme['c-primary-light-100-alpha-200'] : theme['c-content-background'] }]}>
        <TouchableOpacity 
          style={styles.rowContent} 
          activeOpacity={0.7} 
          disabled={favoriteLoading}
          onPress={() => {
            handlePressFavoriteItem(item)
          }}
        >
          <View style={styles.rowIndex}>
            <Text size={12} color={theme['c-font-label']}>{index + 1}</Text>
          </View>
          <View style={styles.rowTexts}>
            <Text numberOfLines={1}>{item.name}</Text>
            <Text numberOfLines={1} size={12} color={theme['c-font-label']}>{item.singer}</Text>
          </View>
        </TouchableOpacity>
      </View>
    )
  }

  const renderContent = () => {
    if (listType === 'favorite') {
      if (favoriteLoading) {
        return (
          <View style={styles.empty}>
            <Text size={13} color={theme['c-font-label']}>加载中...</Text>
          </View>
        )
      }
      if (!favoriteData.length) {
        return (
          <View style={styles.empty}>
            <Text size={13} color={theme['c-font-label']}>收藏列表竟然是空的...</Text>
          </View>
        )
      }
      return (
        <FlatList
          data={favoriteData}
          keyExtractor={item => item.id}
          renderItem={renderFavoriteItem}
          style={styles.list}
        />
      )
    }

    if (!queueData.length) {
      return (
        <View style={styles.empty}>
          <Text size={13} color={theme['c-font-label']}>试听列表竟然是空的...</Text>
        </View>
      )
    }

    return (
      <FlatList
        data={queueData}
        keyExtractor={(item, index) => `${'progress' in item ? item.metadata.musicInfo.id : item.id}_${index}`}
        renderItem={renderQueueItem}
        style={styles.list}
      />
    )
  }

  const handleSwitchType = (type: ListType) => {
    if (type === listType) return
    setListType(type)
    // 切换到收藏列表时，加载收藏列表数据
    if (type === 'favorite') {
      void loadFavorite()
    }
    // 切换到试听列表时，不需要额外操作，因为 queueData 会通过 useEffect 自动更新
  }

  const totalCount = useMemo(() => {
    switch (listType) {
      case 'favorite': return favoriteData.length
      case 'queue':
      default: return queueData.length
    }
  }, [listType, favoriteData.length, queueData.length])

  if (!visible) return null

  return (
    <BaseModal
      ref={modalRef}
      onHide={handleHide}
      keyHide
      bgHide={false}
      bgColor="rgba(0,0,0,0.35)"
      statusBarPadding={false}
    >
      <View style={styles.mask}>
        <View style={[styles.sheet, { backgroundColor: theme['c-content-background'] }]}>
          <View style={styles.header}>
            <Text size={14} numberOfLines={1}>{title}</Text>
            <View style={styles.headerRight}>
              <Text size={12} color={theme['c-font-label']}>{totalCount ? `共 ${totalCount} 首` : ''}</Text>
              <TouchableOpacity activeOpacity={0.7} onPress={() => modalRef.current?.setVisible(false)}>
                <Icon name="close" size={14} />
              </TouchableOpacity>
            </View>
          </View>
          <View style={styles.container}>
            <View style={styles.tabs}>
              <TouchableOpacity
                style={[styles.tabItem, listType === 'queue' ? { borderBottomColor: theme['c-primary'] } : null]}
                activeOpacity={0.7}
                onPress={() => handleSwitchType('queue')}
              >
                <Text size={13} color={listType === 'queue' ? theme['c-primary'] : theme['c-font-label']}>试听列表</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tabItem, listType === 'favorite' ? { borderBottomColor: theme['c-primary'] } : null]}
                activeOpacity={0.7}
                onPress={() => handleSwitchType('favorite')}
              >
                <Text size={13} color={listType === 'favorite' ? theme['c-primary'] : theme['c-font-label']}>我的收藏</Text>
              </TouchableOpacity>
            </View>
            {renderContent()}
          </View>
        </View>
      </View>
    </BaseModal>
  )
})

const baseStyles = createStyle({
  mask: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingBottom: PLAYBAR_OFFSET,
  },
  sheet: {
    width: '100%',
    height: MODAL_HEIGHT,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    elevation: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 4,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  container: {
    flexDirection: 'column',
    paddingBottom: 6,
    flex: 1,
  },
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  list: {
    flex: 1,
    paddingVertical: 4,
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  rowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  rowIndex: {
    width: 30,
    alignItems: 'flex-end',
    paddingRight: 8,
  },
  rowTexts: {
    flex: 1,
  },
  rowHandle: {
    width: 24,
    alignItems: 'center',
  },
})

const styles = StyleSheet.create(baseStyles)

