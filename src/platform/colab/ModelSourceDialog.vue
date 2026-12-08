<template>
  <form
    class="flex w-full min-w-0 flex-col gap-3 pb-3 sm:w-sm"
    @submit.prevent="submit"
  >
    <p class="text-sm wrap-break-word text-muted-foreground">
      {{ description }}
    </p>
    <label class="flex flex-col gap-1 text-sm">
      {{ t('colab.modelPage') }}
      <input
        v-model.trim="url"
        type="url"
        required
        :disabled="busy"
        class="rounded-md border bg-transparent px-2.5 py-2"
        @input="resetLookup"
      />
    </label>
    <template v-if="source">
      <label class="flex flex-col gap-1 text-sm">
        {{ t('colab.modelFile') }}
        <select
          v-model="file"
          required
          :disabled="busy"
          class="w-full rounded-md border bg-secondary px-2.5 py-2"
        >
          <option disabled value="">{{ t('colab.selectFile') }}</option>
          <option v-for="entry in files" :key="entry.file" :value="entry.file">
            {{ entry.file }}
          </option>
        </select>
      </label>
      <label v-if="!target" class="flex flex-col gap-1 text-sm">
        {{ t('colab.modelDirectory') }}
        <select
          v-model="directory"
          required
          :disabled="busy"
          class="rounded-md border bg-secondary px-2.5 py-2"
        >
          <option disabled value="">{{ t('colab.selectDirectory') }}</option>
          <option v-for="option in colab.directories" :key="option">
            {{ option }}
          </option>
        </select>
      </label>
    </template>
    <p v-if="error" class="text-sm text-destructive" role="alert">
      {{ error }}
    </p>
    <p v-if="busy" class="text-sm" role="status">{{ progressLabel }}</p>
    <Button type="submit" class="self-end" :disabled="submitDisabled">
      {{ submitLabel }}
    </Button>
  </form>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import Button from '@comfyorg/design-system/button/Button'

import { useToast } from '@/components/ui/toast/toastStore'
import { useDialogStore } from '@/stores/dialogStore'

import type { ModelSourceTarget } from './colabStore'
import { modelSourceKey, useColabStore } from './colabStore'

const { target } = defineProps<{ target?: ModelSourceTarget }>()
const { t } = useI18n()
const colab = useColabStore()
const dialogs = useDialogStore()
const toast = useToast()
const url = ref('')
const source = ref('')
const files = ref<{ file: string }[]>([])
const file = ref('')
const directory = ref(target?.directory ?? '')
const error = ref('')
const busy = ref(false)
const description = computed(() =>
  target?.existing
    ? t('colab.verifyDescription', { path: target.name })
    : t('colab.modelImportDescription')
)
const progressLabel = computed(() =>
  t(
    source.value && target?.existing ? 'colab.verifying' : 'colab.loadingSource'
  )
)
const submitDisabled = computed(
  () =>
    busy.value ||
    !url.value ||
    Boolean(source.value && (!file.value || !directory.value))
)
const submitLabel = computed(() => {
  if (!source.value) return t('colab.listFiles')
  return t(target?.existing ? 'colab.verifyAndSave' : 'colab.saveSource')
})

onMounted(async () => {
  await colab.refreshSources()
  if (!target || url.value) return
  const key = modelSourceKey(target.directory, target.name)
  const saved = colab.sources.find(
    (item) => modelSourceKey(item.directory, item.name) === key
  )
  url.value = saved?.source ?? ''
})

function resetLookup() {
  source.value = ''
  file.value = ''
  error.value = ''
}

async function findSource() {
  const result = await colab.lookupSource(url.value)
  if (!result.ok) {
    error.value = result.error ?? t('colab.unreachable')
    return
  }
  if (!result.data.files.length) {
    error.value = t('colab.noModelFiles')
    return
  }
  files.value = result.data.files
  source.value = result.data.source
  const basename = target?.name.split(/[/\\]/).at(-1)
  const matches = files.value.filter(
    (entry) => entry.file.split('/').at(-1) === basename
  )
  if (matches.length === 1) file.value = matches[0].file
  else if (files.value.length === 1) file.value = files.value[0].file
}

async function saveSource() {
  const result = await colab.saveSource({
    existing: target?.existing,
    directory: directory.value,
    name: target?.name ?? file.value.split('/').at(-1) ?? '',
    source: source.value,
    file: file.value
  })
  if (!result.ok) {
    error.value = result.error ?? t('colab.unreachable')
    return
  }
  toast.success(
    t(result.data.verified ? 'colab.verifiedSaved' : 'colab.sourceSaved')
  )
  dialogs.closeDialog({ key: 'model-source' })
}

async function submit() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await (source.value ? saveSource() : findSource())
  } finally {
    busy.value = false
  }
}
</script>
