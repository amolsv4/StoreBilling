package com.retailpos.store.service;

import com.retailpos.store.dto.CreateStoreRequest;
import com.retailpos.store.dto.StoreResponse;
import com.retailpos.store.dto.UpdateStoreRequest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Collection;

public interface StoreService {

    StoreResponse create(CreateStoreRequest request);

    StoreResponse update(Long id, UpdateStoreRequest request);

    StoreResponse getById(Long id);

    /** @param storeIds {@code null} = unrestricted; an empty collection yields no rows. */
    Page<StoreResponse> list(Collection<Long> storeIds, Pageable pageable);
}
