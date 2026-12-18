from rest_framework.pagination import PageNumberPagination


class StandardJobPagination(PageNumberPagination):
    """BR-29: Bắt buộc tối đa 20 công việc/trang."""
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 20
