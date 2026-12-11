package com.retailpos.terminal.service;

import com.retailpos.terminal.dto.CreateTerminalRequest;
import com.retailpos.terminal.dto.TerminalResponse;
import com.retailpos.terminal.dto.UpdateTerminalRequest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Collection;

public interface TerminalService {

    TerminalResponse create(CreateTerminalRequest request);

    TerminalResponse update(Long id, UpdateTerminalRequest request);

    TerminalResponse getById(Long id);

    /** @param storeIds {@code null} = unrestricted; an empty collection yields no rows. */
    Page<TerminalResponse> list(Collection<Long> storeIds, Pageable pageable);
}
