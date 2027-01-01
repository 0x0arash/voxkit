'use client'

import { useStaticSearch } from 'fumadocs-core/search/client'
import type { SharedProps } from 'fumadocs-ui/contexts/search'
import {
  SearchDialog, SearchDialogClose, SearchDialogContent, SearchDialogHeader,
  SearchDialogIcon, SearchDialogInput, SearchDialogList, SearchDialogOverlay,
} from 'fumadocs-ui/components/dialog/search'

export default function Search(props: SharedProps) {
  const search = useStaticSearch({ from: '/search.json' })
  return <SearchDialog {...props} {...search}>
    <SearchDialogOverlay />
    <SearchDialogContent>
      <SearchDialogHeader>
        <SearchDialogIcon />
        <SearchDialogInput />
        <SearchDialogClose />
      </SearchDialogHeader>
      <SearchDialogList />
    </SearchDialogContent>
  </SearchDialog>
}
