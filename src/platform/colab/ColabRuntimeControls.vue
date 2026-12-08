<template>
  <template v-if="!installed">
    <Button :disabled="busy" @click="emit('install')">
      <i class="icon-[lucide--download]" /> {{ t('colab.install') }}
    </Button>
  </template>
  <div v-else class="flex flex-wrap items-end gap-2">
    <p v-if="gpu" class="mr-auto self-center text-sm">
      {{ t('colab.session', { gpu: gpu }) }}
    </p>
    <label v-else class="mr-auto flex flex-col gap-1 text-sm">
      {{ t('colab.gpu') }}
      <select
        v-model="selectedGpu"
        class="rounded-md border bg-secondary px-2 py-1.5"
        :disabled="busy"
      >
        <option v-for="gpu in colabGpus" :key="gpu">{{ gpu }}</option>
      </select>
    </label>
    <Button v-if="!gpu" :disabled="busy" @click="emit('connect')">{{
      t('colab.connect')
    }}</Button>
    <Button v-else variant="secondary" :disabled="busy" @click="emit('stop')">{{
      t('colab.stop')
    }}</Button>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import Button from '@comfyorg/design-system/button/Button'

import { colabGpus } from './colabStore'

type Gpu = (typeof colabGpus)[number]
const { installed, gpu, busy } = defineProps<{
  installed: boolean
  gpu: Gpu | null
  busy: boolean
}>()
const selectedGpu = defineModel<Gpu>({ required: true })
const emit = defineEmits<{ install: []; connect: []; stop: [] }>()
const { t } = useI18n()
</script>
