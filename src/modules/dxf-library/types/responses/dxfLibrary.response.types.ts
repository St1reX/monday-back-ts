export type DxfLibraryEntryResponse =
    | { type: 'folder'; name: string; path: string; children: DxfLibraryEntryResponse[] }
    | { type: 'file'; name: string; path: string };
