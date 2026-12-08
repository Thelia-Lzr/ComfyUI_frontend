import { onMounted } from 'vue'

import { t } from '@/i18n'
import { useDialogStore } from '@/stores/dialogStore'

import ModelSourceDialog from './ModelSourceDialog.vue'
import type { ModelSourceTarget } from './colabStore'
import { useColabStore } from './colabStore'

export function useModelSourceDialog() {
  const colab = useColabStore()
  const dialog = useDialogStore()

  onMounted(async () => {
    await colab.refresh()
    if (colab.status?.supported) await colab.refreshSources()
  })

  function openModelSource(target?: ModelSourceTarget) {
    dialog.showDialog({
      key: 'model-source',
      title: t(target ? 'colab.editSource' : 'colab.importSource'),
      component: ModelSourceDialog,
      props: { target },
      dialogComponentProps: { size: 'fit' }
    })
  }

  return { colab, openModelSource }
}
