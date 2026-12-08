<template>
  <section
    class="flex min-h-52 flex-col gap-3 border-t pt-4"
    :aria-labelledby="headingId"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 :id="headingId" class="font-medium">
        {{ t('colab.remoteLibrary') }}
        <span v-if="models" class="ml-1 text-sm text-muted-foreground">
          {{ models.length }}
        </span>
      </h2>
      <Button
        variant="secondary"
        size="sm"
        :disabled="busy"
        @click="emit('refresh')"
      >
        <i class="icon-[lucide--refresh-cw]" />
        {{ t('g.refresh') }}
      </Button>
    </div>
    <SearchInput
      v-if="models?.length"
      v-model="search"
      :accessible-label="t('colab.searchRemoteModels')"
      :placeholder="t('colab.searchRemoteModels')"
      :clear-label="t('g.clear')"
    />
    <p v-if="!models" class="text-sm text-muted-foreground">
      {{ t('colab.remoteLibraryPending') }}
    </p>
    <p v-else-if="!models.length" class="text-sm text-muted-foreground">
      {{ t('colab.remoteLibraryEmpty') }}
    </p>
    <p v-else-if="!visibleModels.length" class="text-sm text-muted-foreground">
      {{ t('colab.remoteLibraryNoMatches') }}
    </p>
    <ul
      v-else
      class="min-h-0 flex-1 divide-y overflow-y-auto rounded-md border"
    >
      <li
        v-for="model in visibleModels"
        :key="model.directory + '/' + model.name"
        class="flex items-center gap-2 px-3 py-2 text-sm"
      >
        <i
          class="icon-[lucide--cloud-check] text-muted-foreground"
          aria-hidden="true"
        />
        <span class="min-w-0 flex-1 truncate" :title="model.name">{{
          model.name
        }}</span>
        <span class="shrink-0 text-xs text-muted-foreground">{{
          model.directory
        }}</span>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import Button from '@comfyorg/design-system/button/Button'
import SearchInput from '@comfyorg/design-system/search-input/SearchInput'

const { models, busy } = defineProps<{
  models: readonly { directory: string; name: string }[] | null
  busy: boolean
}>()
const emit = defineEmits<{ refresh: [] }>()
const { t } = useI18n()
const headingId = useId()
const search = ref('')
const visibleModels = computed(() => {
  const query = search.value.trim().toLocaleLowerCase()
  return (models ?? []).filter((model) =>
    (model.directory + '/' + model.name).toLocaleLowerCase().includes(query)
  )
})
</script>
