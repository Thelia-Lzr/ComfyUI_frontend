<template>
  <Button
    v-if="colab.status?.supported"
    variant="muted-textonly"
    size="sm"
    class="shrink-0 gap-1.5"
    :aria-label="t('colab.title')"
    data-testid="remote-colab"
    @click="colab.open = true"
  >
    <i
      :class="
        colab.status.busy
          ? 'icon-[lucide--loader-circle] animate-spin'
          : 'icon-[lucide--cloud]'
      "
    />
    {{ t('colab.title') }}
    <span v-if="colab.status.gpu" class="text-muted-foreground">{{
      colab.status.gpu
    }}</span>
  </Button>
  <Dialog v-if="colab.status?.supported" v-model:open="colab.open">
    <DialogPortal>
      <DialogOverlay />
      <DialogContent class="flex max-h-[85vh] flex-col gap-4 p-5" size="lg">
        <div class="flex items-center justify-between">
          <DialogTitle class="text-lg">{{ t('colab.title') }}</DialogTitle>
          <DialogClose>
            <Button
              size="icon"
              variant="muted-textonly"
              :aria-label="t('g.close')"
            >
              <i class="icon-[lucide--x]" />
            </Button>
          </DialogClose>
        </div>
        <DialogDescription>{{ t('colab.description') }}</DialogDescription>
        <p v-if="colab.status.phase !== 'idle'" class="text-sm" role="status">
          {{ t('colab.phase.' + colab.status.phase) }}
        </p>
        <p v-if="displayError" role="alert" class="text-sm text-destructive">
          {{ displayError }}
        </p>
        <form
          v-if="authLink"
          class="flex flex-col gap-2"
          @submit.prevent="authorize"
        >
          <a
            :href="authLink"
            target="_blank"
            rel="noopener noreferrer"
            class="underline"
          >
            {{ t('colab.authorizeGoogle') }}
          </a>
          <label class="flex flex-col gap-1 text-sm">
            {{ t('colab.code') }}
            <input
              v-model="code"
              type="password"
              autocomplete="off"
              required
              class="rounded-md border bg-transparent px-2 py-1.5"
            />
          </label>
          <Button type="submit" :disabled="colab.pending || !code.trim()">{{
            t('colab.continue')
          }}</Button>
        </form>
        <ColabRuntimeControls
          v-else
          v-model="colab.gpu"
          :installed="colab.status.installed"
          :gpu="colab.status.gpu"
          :busy
          @install="colab.operate('install')"
          @connect="colab.operate('connect')"
          @stop="colab.operate('stop')"
        />
        <ColabRemoteModelLibrary
          v-if="colab.status.gpu"
          :models="colab.status.remoteModels"
          :busy
          @refresh="colab.operate('refresh-models')"
        />
        <a
          v-if="colab.status.hasResult"
          :href="api.apiURL('/colab/result')"
          download
          class="text-sm underline"
        >
          {{ t('colab.result') }}
        </a>
      </DialogContent>
    </DialogPortal>
  </Dialog>
</template>

<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import Button from '@comfyorg/design-system/button/Button'
import Dialog from '@comfyorg/design-system/dialog/Dialog'
import DialogClose from '@comfyorg/design-system/dialog/DialogClose'
import DialogContent from '@comfyorg/design-system/dialog/DialogContent'
import DialogDescription from '@comfyorg/design-system/dialog/DialogDescription'
import DialogOverlay from '@comfyorg/design-system/dialog/DialogOverlay'
import DialogPortal from '@comfyorg/design-system/dialog/DialogPortal'
import DialogTitle from '@comfyorg/design-system/dialog/DialogTitle'

import { api } from '@/scripts/api'
import ColabRemoteModelLibrary from './ColabRemoteModelLibrary.vue'
import ColabRuntimeControls from './ColabRuntimeControls.vue'
import { useColabStore } from './colabStore'

const { t } = useI18n()
const colab = useColabStore()
const code = ref('')
const displayError = computed(
  () =>
    colab.error ||
    colab.status?.error ||
    (colab.unreachable ? t('colab.unreachable') : '')
)
const busy = computed(() => colab.pending || colab.status?.busy === true)
const authLink = computed(() =>
  colab.status?.authUrl?.startsWith('https://accounts.google.com/')
    ? colab.status.authUrl
    : undefined
)
const { pause, resume } = useIntervalFn(() => void colab.refresh(), 1000, {
  immediate: false
})
watch(
  () => colab.open,
  async (open) => {
    if (open) {
      await colab.refresh()
      if (
        colab.open &&
        colab.status?.gpu &&
        !colab.status.remoteModels &&
        !busy.value
      ) {
        await colab.operate('refresh-models')
      }
    } else {
      code.value = ''
    }
  }
)
watch(
  () => colab.open || colab.status?.busy === true,
  (active) => {
    if (active) resume()
    else pause()
  },
  { immediate: true }
)
onMounted(() => void colab.refresh())

async function authorize() {
  const authorizationCode = code.value.trim()
  code.value = ''
  await colab.operate('authorize', { code: authorizationCode })
}
</script>
