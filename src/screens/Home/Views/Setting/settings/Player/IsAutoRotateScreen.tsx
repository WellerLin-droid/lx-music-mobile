import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import { memo, useEffect } from 'react'
import { View } from 'react-native'
import { useSettingValue } from '@/store/setting/hook'
import { setAutoRotateScreen } from '@/utils/nativeModules/utils'

import CheckBoxItem from '../../components/CheckBoxItem'

export default memo(() => {
  const t = useI18n()
  const isAutoRotateScreen = useSettingValue('player.isAutoRotateScreen')
  const setIsAutoRotateScreen = (isAutoRotateScreen: boolean) => {
    updateSetting({ 'player.isAutoRotateScreen': isAutoRotateScreen })
  }

  // 应用屏幕旋转设置
  useEffect(() => {
    setAutoRotateScreen(isAutoRotateScreen)
  }, [isAutoRotateScreen])

  return (
    <View style={styles.content}>
      <CheckBoxItem check={isAutoRotateScreen} label={t('setting_player_auto_rotate_screen')} onChange={setIsAutoRotateScreen} />
    </View>
  )
})


const styles = createStyle({
  content: {
    marginTop: 5,
    // marginBottom: 15,
  },
})
